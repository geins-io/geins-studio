import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CompanyPage from '../[id].vue';

interface Held {
  promise: Promise<unknown>;
  resolve: (value: unknown) => void;
}

const { responses, calls, hold } = vi.hoisted(() => ({
  responses: {} as Record<string, unknown>,
  calls: [] as string[],
  hold: (): Held => {
    let resolve: (value: unknown) => void = () => {};
    const promise = new Promise((r) => (resolve = r));
    return { promise, resolve };
  },
}));

// Answers any repository path from `responses`, and everything else with [].
mockNuxtImport('useGeinsRepository', () => () => {
  const node = (path: string): unknown =>
    new Proxy(() => {}, {
      get: (_, key) =>
        typeof key === 'symbol' || key === 'then'
          ? undefined
          : node(path ? `${path}.${key}` : key),
      apply: () => {
        if (path.endsWith('.id')) return node(path);
        calls.push(path);
        const response = responses[path];
        return Promise.resolve(
          typeof response === 'function' ? response() : (response ?? []),
        );
      },
    });
  return node('');
});

const REP = {
  _id: 'rep-1',
  name: 'Rep One',
  displayName: 'Rep One',
  active: true,
  accounts: [{ _id: '64' }],
  districts: [],
};

const DISTRICT = { _id: 'd1', name: 'Germany', accounts: [], salesReps: [] };
const COMPANY = {
  _id: '64',
  name: 'Test GmbH',
  active: true,
  vatNumber: 'DE1',
  externalId: 'EXT1',
  channels: ['1'],
  tags: ['group:Wholesale'],
  buyers: [],
  priceLists: [],
  addresses: [],
  salesDistrictId: 'd1',
};

let vat: Held;
let coverage: Held;

const mountPage = async () => {
  clearNuxtData();
  const page = await mountSuspended(CompanyPage, {
    route: '/customers/companies/64',
  });
  await flushPromises();
  return page;
};
type Page = Awaited<ReturnType<typeof mountPage>>;

const field = (page: Page, name: string) =>
  page.find<HTMLInputElement>(`input[name="details.${name}"]`);
const tagsField = (page: Page, entityKey: string) =>
  page
    .findAllComponents({ name: 'FormInputTagsSearch' })
    .find((input) => input.props('entityKey') === entityKey)!;
const repsInput = (page: Page) => tagsField(page, 'sales_rep').find('input');
const districtSelect = (page: Page) => page.find('button[role="combobox"]');
// Locale messages aren't loaded in tests, so the label is its key.
const saveButton = (page: Page) =>
  page
    .findAll('button')
    .find((button) => button.text().includes('save_entity'))!;
const saveDisabled = (page: Page) =>
  saveButton(page).attributes('disabled') !== undefined;
// Longer than the form's 500 ms sync to the entity.
const formSync = () => new Promise((resolve) => setTimeout(resolve, 700));

describe('company edit page while background requests are pending', () => {
  beforeEach(() => {
    calls.length = 0;
    vat = hold();
    coverage = hold();
    Object.assign(responses, {
      'customerApi.company.get': COMPANY,
      'customerApi.company.update': COMPANY,
      'customerApi.salesDistrict.list': [DISTRICT],
      'customerApi.validateVatNumber': vat.promise,
      'customerApi.salesRep.queryAll': [REP],
      'customerApi.company.salesCoverage': coverage.promise,
    });
  });

  it('fills the form without waiting for them', async () => {
    const page = await mountPage();

    expect(field(page, 'name').element.value).toBe('Test GmbH');
    expect(field(page, 'vatNumber').element.value).toBe('DE1');
    expect(field(page, 'externalId').element.value).toBe('EXT1');
    expect(tagsField(page, 'channel').props('modelValue')).toEqual(['1']);
    expect(tagsField(page, 'company_group').props('modelValue')).toEqual([
      'Wholesale',
    ]);
    expect(repsInput(page).element.disabled).toBe(true);
    expect(districtSelect(page).attributes('disabled')).toBeDefined();
  });

  it('keeps an edit made meanwhile and counts it as unsaved', async () => {
    const page = await mountPage();
    await field(page, 'name').setValue('Renamed GmbH');
    await formSync();
    expect(saveDisabled(page)).toBe(false);

    coverage.resolve({ salesReps: [] });
    vat.resolve({ valid: true, name: '', address: '' });
    await flushPromises();
    await formSync();

    expect(field(page, 'name').element.value).toBe('Renamed GmbH');
    expect(saveDisabled(page)).toBe(false);
  });

  it('shows the saved reps once loaded, without unsaved changes', async () => {
    const page = await mountPage();
    coverage.resolve({ salesReps: [] });
    await flushPromises();
    await formSync();

    expect(repsInput(page).element.disabled).toBe(false);
    expect(tagsField(page, 'sales_rep').props('modelValue')).toEqual(['rep-1']);
    expect(districtSelect(page).attributes('disabled')).toBeUndefined();
    expect(districtSelect(page).text()).toContain('Germany');
    expect(saveDisabled(page)).toBe(true);
  });

  it('leaves the reps alone when saving while a reload is pending', async () => {
    const reload = hold();
    const pending = [coverage, reload];
    responses['customerApi.company.salesCoverage'] = () =>
      pending.shift()?.promise;
    const page = await mountPage();
    const saves = () =>
      calls.filter((call) => call === 'customerApi.company.update').length;

    await field(page, 'name').setValue('First edit');
    await formSync();
    await saveButton(page).trigger('click');
    await vi.waitFor(() => expect(saves()).toBe(1));
    await flushPromises();

    // The first load's reps land while the save's own reload is pending.
    coverage.resolve({ salesReps: [] });
    await flushPromises();
    await field(page, 'name').setValue('Second edit');
    await formSync();
    await saveButton(page).trigger('click');
    await vi.waitFor(() => expect(saves()).toBe(2));
    await flushPromises();
    expect(calls.filter((call) => call.includes('.account.'))).toEqual([]);
  });

  it('sends a VAT number that is still being checked only once', async () => {
    await mountPage();
    await formSync();

    expect(
      calls.filter((call) => call === 'customerApi.validateVatNumber'),
    ).toHaveLength(1);
  });
});
