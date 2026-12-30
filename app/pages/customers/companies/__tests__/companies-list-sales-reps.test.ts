import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CustomerCompanyList } from '#shared/types';
import CompaniesPage from '../index.vue';

const { salesReps, queryAll } = vi.hoisted(() => {
  const salesReps = {
    read: (): Promise<unknown> => Promise.resolve([]),
  };
  return { salesReps, queryAll: vi.fn((_query: unknown) => salesReps.read()) };
});

const company = (id: string) => ({
  _id: id,
  name: `Company ${id}`,
  active: true,
  tags: [],
  channels: [],
  buyers: [],
  priceLists: [],
  // The deprecated field leaves out reps without a Studio user.
  salesReps: [],
});

mockNuxtImport('useGeinsRepository', () => () => ({
  customerApi: {
    company: {
      list: () =>
        Promise.resolve(
          Array.from({ length: 40 }, (_, index) => company(`${index + 1}`)),
        ),
    },
    salesDistrict: { list: () => Promise.resolve([]) },
    salesOrganization: { list: () => Promise.resolve([]) },
    salesRep: { queryAll },
  },
}));

const REPS = [
  {
    _id: 'rep-1',
    displayName: 'Portal Rep',
    salesOrganizationName: 'Agent AB',
    accounts: [{ _id: '1' }, { _id: '40' }],
  },
];

const mountPage = async () => {
  clearNuxtData();
  const page = await mountSuspended(CompaniesPage, {
    route: '/customers/companies',
  });
  await flushPromises();
  const table = () => {
    const view = page.findComponent({ name: 'TableView' });
    const rows: CustomerCompanyList[] = view.props('data');
    return {
      loading: view.props('loading'),
      reps: rows.slice(0, 2).map((row) => row.salesReps),
    };
  };
  return { page, table };
};

describe('companies list Sales reps column', () => {
  beforeEach(() => {
    salesReps.read = () => Promise.resolve(REPS);
  });

  it('shows the reps whose own grants hold the company', async () => {
    const { table } = await mountPage();

    const [first, second] = table().reps;
    expect(first).toMatchObject({
      disabled: false,
      contentValue: ['Portal Rep – Agent AB'],
    });
    // Active reps only, as on the company page.
    expect(queryAll).toHaveBeenCalledWith({ active: true });
    expect(second).toMatchObject({ disabled: true });
    expect(second?.displayValue).toContain('no_entity');
  });

  it('shows the list before the reps are in, without claiming there are none', async () => {
    let resolve: (value: unknown) => void = () => {};
    const pending = new Promise((r) => (resolve = r));
    salesReps.read = () => pending;
    const { table } = await mountPage();

    expect(table().loading).toBe(false);
    expect(table().reps.map((cell) => cell.displayValue)).toEqual(['–', '–']);

    resolve(REPS);
    await flushPromises();
    expect(table().reps[0]?.contentValue).toEqual(['Portal Rep – Agent AB']);
  });

  it('fills the cells on the page the user is on', async () => {
    let resolve: (value: unknown) => void = () => {};
    const pending = new Promise((r) => (resolve = r));
    salesReps.read = () => pending;
    const { page } = await mountPage();
    const body = () => page.find('tbody').text();
    await page
      .findAll('button')
      .find((button) => button.text().includes('next'))!
      .trigger('click');
    await flushPromises();
    expect(body()).toContain('Company 40');
    expect(body()).not.toContain('nr_of_entity');

    resolve(REPS);
    await flushPromises();
    expect(body()).toContain('Company 40');
    expect(body()).toContain('nr_of_entity');
  });

  it('keeps the list when the reps fail to load', async () => {
    salesReps.read = () => Promise.reject(new Error('down'));
    const { table } = await mountPage();

    expect(table().loading).toBe(false);
    expect(table().reps.map((cell) => cell.displayValue)).toEqual(['–', '–']);
  });
});
