/* eslint-disable import/order, import/first */
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { CompanyBuyerUpdate } from '#shared/types';

const { customerApi, buyerApi } = vi.hoisted(() => {
  const buyerApi = { create: vi.fn(), update: vi.fn(), assign: vi.fn() };
  return {
    buyerApi,
    customerApi: {
      customer: { get: vi.fn() },
      company: { id: () => ({ buyer: buyerApi }) },
    },
  };
});

mockNuxtImport('useGeinsRepository', () => () => ({ customerApi }));

import CompanyBuyerPanel from '../CompanyBuyerPanel.vue';

// PanelEdit renders inline — the real Sheet teleports out of the wrapper.
const stubs = {
  PanelEdit: {
    name: 'PanelEdit',
    emits: ['save'],
    template: '<div><slot /></div>',
  },
};

const ANNA: CompanyBuyerUpdate = {
  _id: 'anna@example.com',
  firstName: 'Anna',
  lastName: 'Andersson',
  phone: '+46 70 000 00 00',
  active: true,
  priceLists: [],
};

let mounted: { unmount: () => void }[] = [];
afterEach(() => {
  mounted.forEach((m) => m.unmount());
  mounted = [];
  vi.clearAllMocks();
});

async function mountPanel() {
  const panel = await mountSuspended(CompanyBuyerPanel, {
    props: {
      open: false,
      mode: 'add',
      buyer: undefined,
      companyId: 'c1',
      companyName: 'Acme',
      priceLists: [],
    },
    global: { stubs },
  });
  mounted.push(panel);
  return panel;
}

type Panel = Awaited<ReturnType<typeof mountPanel>>;

async function openWith(
  panel: Panel,
  mode: 'add' | 'edit',
  buyer?: CompanyBuyerUpdate,
) {
  await panel.setProps({ open: false });
  await panel.setProps({ mode, buyer });
  await panel.setProps({ open: true });
  await flushPromises();
}

const field = (panel: Panel, autocomplete: string) =>
  (
    panel.find(`input[autocomplete="${autocomplete}"]`)
      .element as HTMLInputElement
  ).value;

describe('CompanyBuyerPanel — reopening for another buyer', () => {
  it("starts an add with none of the previously edited buyer's fields", async () => {
    const panel = await mountPanel();
    await openWith(panel, 'edit', ANNA);
    expect(field(panel, 'given-name')).toBe('Anna');
    expect(field(panel, 'tel')).toBe('+46 70 000 00 00');

    await openWith(panel, 'add');
    expect(field(panel, 'given-name')).toBe('');
    expect(field(panel, 'family-name')).toBe('');
    expect(field(panel, 'email')).toBe('');
    expect(field(panel, 'tel')).toBe('');
  });

  it("drops fields the next buyer doesn't have", async () => {
    const panel = await mountPanel();
    await openWith(panel, 'edit', ANNA);
    await openWith(panel, 'edit', {
      _id: 'bo@example.com',
      firstName: 'Bo',
      active: true,
    });
    expect(field(panel, 'given-name')).toBe('Bo');
    expect(field(panel, 'family-name')).toBe('');
    expect(field(panel, 'tel')).toBe('');
  });
});

describe('CompanyBuyerPanel — sending active', () => {
  const INACTIVE: CompanyBuyerUpdate = { ...ANNA, active: false };

  // The first switch in the panel is the active toggle.
  const toggleActive = (panel: Panel) =>
    panel.find('button[role="switch"]').trigger('click');

  const sentCount = () =>
    buyerApi.update.mock.calls.length + buyerApi.create.mock.calls.length;

  // vee-validate settles on a timer, so flushPromises alone is too early.
  async function save(panel: Panel) {
    const before = sentCount();
    panel.findComponent({ name: 'PanelEdit' }).vm.$emit('save');
    await vi.waitFor(() => expect(sentCount()).toBe(before + 1));
    await flushPromises();
  }

  it.each([
    ['active', ANNA],
    ['inactive', INACTIVE],
  ])(
    'leaves active out when only the phone of an %s buyer changes',
    async (_, buyer) => {
      const panel = await mountPanel();
      await openWith(panel, 'edit', buyer);
      await panel
        .find('input[autocomplete="tel"]')
        .setValue('+46 70 111 11 11');
      await save(panel);

      expect(buyerApi.update).toHaveBeenCalledOnce();
      const [id, payload] = buyerApi.update.mock.calls[0]!;
      expect(id).toBe('anna@example.com');
      expect(payload.phone).toBe('+46 70 111 11 11');
      expect(payload).not.toHaveProperty('active');
    },
  );

  it.each([
    ['off', ANNA, false],
    ['on', INACTIVE, true],
  ])(
    'sends the new active when the toggle is switched %s',
    async (_, buyer, expected) => {
      const panel = await mountPanel();
      await openWith(panel, 'edit', buyer);
      await toggleActive(panel);
      await save(panel);

      expect(buyerApi.update.mock.calls[0]![1].active).toBe(expected);
    },
  );

  it('leaves active out when the toggle is switched back', async () => {
    const panel = await mountPanel();
    await openWith(panel, 'edit', INACTIVE);
    await toggleActive(panel);
    await toggleActive(panel);
    await save(panel);

    expect(buyerApi.update).toHaveBeenCalledOnce();
    expect(buyerApi.update.mock.calls[0]![1]).not.toHaveProperty('active');
  });

  it('compares with the buyer the panel was last opened for', async () => {
    const panel = await mountPanel();
    await openWith(panel, 'edit', ANNA);
    await openWith(panel, 'edit', INACTIVE);
    await save(panel);
    expect(buyerApi.update.mock.calls[0]![1]).not.toHaveProperty('active');

    await openWith(panel, 'edit', INACTIVE);
    await toggleActive(panel);
    await save(panel);
    expect(buyerApi.update.mock.calls[1]![1].active).toBe(true);
  });

  it('still sends active when a buyer is created', async () => {
    const panel = await mountPanel();
    await openWith(panel, 'add');
    await panel.find('input[autocomplete="email"]').setValue('bo@example.com');
    await save(panel);

    expect(buyerApi.create).toHaveBeenCalledOnce();
    expect(buyerApi.create.mock.calls[0]![0].active).toBe(true);
  });
});
