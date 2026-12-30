import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import CompanyPage from '../[id].vue';

const { responses, updates } = vi.hoisted(() => ({
  responses: {} as Record<string, unknown>,
  updates: [] as unknown[],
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
        const response = responses[path];
        return Promise.resolve(
          typeof response === 'function' ? response() : (response ?? []),
        );
      },
    });
  return node('');
});

const COMPANY = {
  _id: '64',
  name: 'Test GmbH',
  active: true,
  vatNumber: 'DE123456789',
  channels: ['1'],
  tags: [],
  buyers: [],
  priceLists: [],
  addresses: [],
};
const INVALID = { vatNumber: '123456789', countryCode: 'DE', valid: false };
const WARNING = 'customers.vat_not_charged_vies_invalid';

// Longer than the form's 500 ms sync to the entity.
const formSync = () => new Promise((resolve) => setTimeout(resolve, 700));

async function openSettings(exVat: boolean, vatAnswer: unknown) {
  Object.assign(responses, {
    'customerApi.company.get': { ...COMPANY, exVat },
    'customerApi.company.update': { ...COMPANY, exVat },
    'customerApi.company.salesCoverage': { salesReps: [] },
    'customerApi.validateVatNumber': vatAnswer,
  });
  clearNuxtData();
  const page = await mountSuspended(CompanyPage, {
    route: '/customers/companies/64',
  });
  await flushPromises();
  await page
    .findAll('button')
    .find((button) => button.text() === 'settings')!
    .trigger('click');
  await flushPromises();
  expect(page.text()).toContain('customers.charge_vat_description');
  return page;
}

describe('company edit page VIES warning', () => {
  it('follows the Charge VAT switch and leaves saving possible', async () => {
    const page = await openSettings(false, INVALID);
    expect(page.text()).not.toContain(WARNING);

    const chargeVat = page
      .findAllComponents({ name: 'ContentSwitch' })
      .find((s) => s.props('label') === 'customers.charge_vat')!;
    chargeVat.vm.$emit('update:checked', false);
    await flushPromises();
    expect(page.text()).toContain(WARNING);

    await formSync();
    await page
      .findAll('button')
      .find((button) => button.text().includes('save_entity'))!
      .trigger('click');
    await vi.waitFor(() => expect(updates).toHaveLength(1));
    expect(updates[0]).toMatchObject({ exVat: true });
  });

  it.each([
    ['the number is valid', { ...INVALID, valid: true }],
    ['VIES is down', { vatNumber: null, countryCode: null, valid: false }],
    ['the check fails', () => Promise.reject(new Error('503'))],
    ['VIES has not answered', () => new Promise(() => {})],
  ])('shows nothing when %s', async (_, vatAnswer) => {
    const page = await openSettings(true, vatAnswer);
    expect(page.text()).not.toContain(WARNING);
  });
});
