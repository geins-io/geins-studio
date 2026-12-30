import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { defineComponent } from 'vue';
import type { PriceListProduct, PriceListRule } from '#shared/types';
import PriceListVolumePricingPanel from '../PriceListVolumePricingPanel.vue';

mockNuxtImport('useGeinsRepository', () => () => ({ productApi: {} }));

const Passthrough = defineComponent({
  template: '<div><slot /></div>',
});
const PriceListRules = defineComponent({
  name: 'PriceListRules',
  props: { rules: { type: Array, default: () => [] } },
  emits: ['update', 'remove', 'update-rule'],
  template: '<div />',
});

const optOut: PriceListRule = {
  quantity: 10,
  price: 100,
  margin: 40,
  discountPercent: 0,
  global: false,
  optedOutId: '7',
};
const other: PriceListProduct = {
  productId: 'p2',
  staggeredCount: 1,
  price: 50,
};
const manual: PriceListRule = {
  quantity: 5,
  price: 90,
  global: false,
  lastFieldChanged: 'price',
};

let mounted: { unmount: () => void } | undefined;
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  vi.useRealTimers();
});

/** Saves the panel after its rules became `edited`, and returns the rows it hands back. */
async function save(
  rules: PriceListRule[],
  edited?: PriceListRule[],
  priceListProducts: PriceListProduct[] = [other],
) {
  const panel = await mountSuspended(PriceListVolumePricingPanel, {
    props: {
      open: true,
      rules,
      productId: 'p1',
      productName: 'Chair',
      priceListId: 'pl1',
      priceListProducts,
    },
    global: {
      stubs: {
        Sheet: Passthrough,
        SheetTrigger: Passthrough,
        SheetContent: Passthrough,
        SheetHeader: Passthrough,
        SheetTitle: Passthrough,
        SheetDescription: Passthrough,
        SheetBody: Passthrough,
        SheetFooter: Passthrough,
        PriceListRules,
      },
    },
  });
  mounted = panel;
  if (edited) {
    panel.findComponent(PriceListRules).vm.$emit('update', edited);
    await vi.advanceTimersByTimeAsync(1000);
  }
  await panel.findAll('button').at(-1)!.trigger('click');
  return panel.emitted('save')?.at(-1)?.[0];
}

describe('PriceListVolumePricingPanel — a price break opted out of its rule', () => {
  it('stays opted out when another price break is saved', async () => {
    expect(await save([optOut], [optOut, manual])).toEqual([
      other,
      { productId: 'p1', staggeredCount: 5, price: 90 },
    ]);
  });

  it('opts back in when it is removed', async () => {
    expect(await save([optOut], [])).toEqual([
      other,
      { _id: '7', productId: 'p1', staggeredCount: 10, delete: true },
    ]);
  });

  it('gets its own price when one is entered', async () => {
    expect(
      await save(
        [optOut],
        [{ ...optOut, price: 70, lastFieldChanged: 'price' }],
      ),
    ).toEqual([other, { productId: 'p1', staggeredCount: 10, price: 70 }]);
  });

  it.each([
    [
      'of a saved opt-out',
      { _id: '7', productId: 'p1', staggeredCount: 10, delete: true },
    ],
    ['of an unsaved opt-out', { productId: 'p1', staggeredCount: 10 }],
  ])(
    'keeps an opt-in %s when another price break is saved',
    async (_, optIn) => {
      expect(await save([], [manual], [other, optIn])).toEqual([
        other,
        optIn,
        { productId: 'p1', staggeredCount: 5, price: 90 },
      ]);
    },
  );
});
