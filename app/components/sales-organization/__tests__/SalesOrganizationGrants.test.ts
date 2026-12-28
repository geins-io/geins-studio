import { DOMWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { createI18n } from 'vue-i18n';
import type {
  CustomerCompanyOption,
  SalesGrant,
  SalesOrganizationGrantIds,
} from '#shared/types';
import en from '../../../../i18n/locales/en.json';
import { mountWithContext } from '../../../../test/helpers';
import SalesOrganizationGrants from '../SalesOrganizationGrants.vue';

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: { en, sv: en },
});

const company = (
  _id: string,
  name: string,
  salesDistrictId = '',
): CustomerCompanyOption => ({
  _id,
  _type: 'geins.wholesale_account_summary',
  name,
  externalId: `K-${_id}`,
  active: true,
  salesDistrictId,
  salesDistrictName: salesDistrictId === 'd1' ? 'North' : '',
});
const companies = [
  company('a1', 'Acme', 'd1'),
  company('a2', 'Bolt', 'd1'),
  company('a3', 'Cobalt'),
];
const readOnlyGrant = (_id: string): SalesGrant => ({
  _id,
  _type: 'geins.wholesale_sales_grant',
  source: 'monitor',
  readOnly: true,
});

type Wrapper = Awaited<ReturnType<typeof mountWithContext>>;
let mounted: Wrapper | undefined;
afterEach(() => mounted?.unmount());

const mountGrants = async (
  initial: SalesOrganizationGrantIds,
  props: Record<string, unknown> = {},
) => {
  const grants = ref(initial);
  const Host = defineComponent({
    setup: () => () =>
      h(SalesOrganizationGrants, {
        grants: grants.value,
        'onUpdate:grants': (value: SalesOrganizationGrantIds) =>
          (grants.value = value),
        organizationName: 'Nordic',
        districts: [
          { _id: 'd1', name: 'North' },
          { _id: 'd2', name: 'South' },
        ],
        companies,
        ...props,
      }),
  });
  mounted = await mountWithContext(Host, { global: { plugins: [i18n] } });
  return { wrapper: mounted, grants };
};

const flush = async () => {
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
};
const tags = (wrapper: Wrapper) =>
  wrapper.findAllComponents({ name: 'SelectorTag' });
const click = async (scope: { findAll: Wrapper['findAll'] }, text: string) => {
  const button = scope.findAll('button').find((b) => b.text() === text);
  if (!button) throw new Error(`no "${text}" button`);
  await button.trigger('click');
  await flush();
};
const body = new DOMWrapper(document.body);
const row = (text: string) =>
  body.findAll('tbody tr').find((tr) => tr.text().includes(text))!;
const checkbox = (text: string) => row(text).find('[role="checkbox"]');
const lock = (text: string) =>
  row(text).find('[aria-label="Maintained in Monitor"]');

describe('SalesOrganizationGrants', () => {
  it('shows a tag per district and one for the companies, without counts in parentheses', async () => {
    const { wrapper } = await mountGrants({
      districtIds: ['d1', 'd2'],
      accountIds: ['a3', 'gone'],
    });
    expect(tags(wrapper).map((tag) => tag.text())).toEqual([
      'North',
      'South',
      '2 manually selected companies',
    ]);
    expect(wrapper.find('[data-test="grants-total"]').text()).toBe(
      '3 companies in total',
    );
  });

  it('locks the companies a picked district gives, warns, and drops them on save', async () => {
    const { wrapper, grants } = await mountGrants({
      districtIds: [],
      accountIds: ['a1', 'a3'],
    });
    await click(wrapper, 'Browse');
    expect(row('North').text()).toContain('2');
    await checkbox('North').trigger('click');
    await flush();
    expect(body.find('[data-test="selector-save-warning"]').text()).toBe(
      '1 company is already in North and will be removed.',
    );
    await click(body, 'Companies');
    expect(row('Acme').text()).toContain('Through North');
    expect(row('Acme').text()).toContain('K-a1');
    expect(checkbox('Bolt').attributes('aria-checked')).toBe('true');
    expect(checkbox('Bolt').attributes('disabled')).toBeDefined();
    expect(row('Cobalt').text()).toContain('No district');
    expect(checkbox('Cobalt').attributes('disabled')).toBeUndefined();
    await click(body, 'Add selected');
    expect(grants.value).toEqual({ districtIds: ['d1'], accountIds: ['a3'] });
  });

  it('never removes a read-only grant', async () => {
    const { wrapper, grants } = await mountGrants(
      { districtIds: ['d1'], accountIds: ['a1', 'a3'] },
      {
        savedGrants: {
          districts: [readOnlyGrant('d1')],
          accounts: [readOnlyGrant('a1')],
        },
      },
    );
    const [district, picked] = tags(wrapper);
    expect(district!.find('button').exists()).toBe(false);
    await picked!.find('button').trigger('click');
    await flush();
    expect(grants.value).toEqual({ districtIds: ['d1'], accountIds: ['a1'] });

    await click(wrapper, 'Browse');
    expect(checkbox('North').attributes('disabled')).toBeDefined();
    expect(lock('North').exists()).toBe(true);
    expect(lock('South').exists()).toBe(false);
    // Its district gives it too, but it can't go, so there's nothing to warn about.
    expect(body.find('[data-test="selector-save-warning"]').exists()).toBe(
      false,
    );
    await click(body, 'Companies');
    expect(checkbox('Acme').attributes('disabled')).toBeDefined();
    expect(row('Acme').text()).not.toContain('Through');
    expect(lock('Acme').exists()).toBe(true);
    // Locked by its district, which its own text says.
    expect(checkbox('Bolt').attributes('disabled')).toBeDefined();
    expect(lock('Bolt').exists()).toBe(false);
    await click(body, 'Add selected');
    expect(grants.value).toEqual({ districtIds: ['d1'], accountIds: ['a1'] });
  });

  // The API can hold both; only Browse, which warns first, drops the company.
  it('keeps a covered company when another tag is removed', async () => {
    const { wrapper, grants } = await mountGrants({
      districtIds: ['d1', 'd2'],
      accountIds: ['a1'],
    });
    await tags(wrapper)[1]!.find('button').trigger('click');
    await flush();
    expect(grants.value).toEqual({ districtIds: ['d1'], accountIds: ['a1'] });
  });

  it('keeps Browse off until the companies are in, and says when nothing is picked', async () => {
    const { wrapper } = await mountGrants(
      { districtIds: [], accountIds: [] },
      { companies: [], companiesError: true },
    );
    expect(wrapper.text()).toContain('No districts or companies selected yet.');
    const browse = wrapper.findAll('button').find((b) => b.text() === 'Browse');
    expect(browse!.attributes('disabled')).toBeDefined();
    expect(wrapper.find('[data-test="grants-companies-error"]').exists()).toBe(
      true,
    );
  });
});
