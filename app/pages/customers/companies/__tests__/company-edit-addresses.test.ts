import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import CompanyPage from '../[id].vue';

const { responses, updates } = vi.hoisted(() => ({
  responses: {} as Record<string, unknown>,
  updates: [] as { name: string; addresses?: unknown }[],
}));

// Answers any repository path from `responses`, and everything else with [].
mockNuxtImport('useGeinsRepository', () => () => {
  const node = (path: string): unknown =>
    new Proxy(() => {}, {
      get: (_, key) =>
        typeof key === 'symbol' || key === 'then'
          ? undefined
          : node(path ? `${path}.${key}` : key),
      apply: (_target, _this, args) => {
        if (path.endsWith('.id')) return node(path);
        if (path === 'customerApi.company.update') updates.push(args[1]);
        return Promise.resolve(responses[path] ?? []);
      },
    });
  return node('');
});

const address = (_id: string, addressType: string, readOnly = false) => ({
  _id,
  addressType,
  addressReferenceId: `ref-${_id}`,
  careOf: 'Reception',
  company: 'Test GmbH',
  addressLine1: `Street ${_id}`,
  addressLine3: 'Gate 4',
  zip: '111 22',
  city: 'Berlin',
  country: 'DE',
  readOnly,
});
const ADDRESSES = [
  address('b1', 'billing', true),
  address('s1', 'shipping', true),
  address('s2', 'shipping'),
];
const COMPANY = {
  _id: '64',
  name: 'Test GmbH',
  active: true,
  vatNumber: 'DE1',
  channels: ['1'],
  tags: [],
  buyers: [],
  priceLists: [],
  addresses: ADDRESSES,
};

// Longer than the form's 500 ms sync to the entity.
const formSync = () => new Promise((resolve) => setTimeout(resolve, 700));

describe('company edit page addresses', () => {
  it('lists every address and sends them all when one changed', async () => {
    Object.assign(responses, {
      'customerApi.company.get': COMPANY,
      'customerApi.company.update': COMPANY,
      'customerApi.company.salesCoverage': { salesReps: [] },
      'customerApi.validateVatNumber': { valid: true },
    });
    clearNuxtData();
    const page = await mountSuspended(CompanyPage, {
      route: '/customers/companies/64',
    });
    await flushPromises();
    const panels = () =>
      page.findAllComponents({ name: 'ContentEditAddressPanel' });
    const saveButton = () =>
      page.findAll('button').find((b) => b.text().includes('save_entity'))!;

    expect(panels().map((p) => p.props('address')._id)).toEqual(['b1']);
    const shippingTab = page
      .findAll('[role="tab"]')
      .find((tab) => tab.text() === 'shipping_address')!;
    await shippingTab.trigger('mousedown', { button: 0 });
    await flushPromises();
    expect(panels().map((p) => p.props('address')._id)).toEqual(['s1', 's2']);

    // A name change alone leaves the addresses out, so the API keeps them.
    await page.find('input[name="details.name"]').setValue('Renamed GmbH');
    await formSync();
    await saveButton().trigger('click');
    await vi.waitFor(() => expect(updates).toHaveLength(1));
    await flushPromises();
    expect(updates[0]).toMatchObject({ name: 'Renamed GmbH' });
    expect(updates[0]!.addresses).toBeUndefined();

    const edited = { ...ADDRESSES[2], email: 'new@example.com' };
    panels()[1]!.vm.$emit('save', edited);
    await formSync();
    await saveButton().trigger('click');
    await vi.waitFor(() => expect(updates).toHaveLength(2));
    expect(updates[1]!.addresses).toEqual([ADDRESSES[0], ADDRESSES[1], edited]);
  });
});
