// @vitest-environment node
/* eslint-disable import/order, import/first */
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ref } from 'vue';
import type {
  PriceListProduct,
  ProductPriceList,
  ProductPriceListUpdate,
} from '#shared/types';

const { newPreview, savedPreview, priceListId, toast } = vi.hoisted(() => {
  const savedPreview = vi.fn();
  return {
    newPreview: vi.fn(),
    savedPreview,
    priceListId: vi.fn(() => ({ preview: savedPreview })),
    toast: vi.fn(),
  };
});

mockNuxtImport('useGeinsRepository', () => () => ({
  productApi: { priceList: { preview: newPreview, id: priceListId } },
}));
mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }));
mockNuxtImport('useGeinsLog', () => () => ({ geinsLogError: vi.fn() }));

vi.mock('@/components/ui/toast/use-toast', () => ({
  useToast: () => ({ toast }),
}));

import { usePriceListPreview } from '../pricing/usePriceListPreview';

const rows: PriceListProduct[] = [
  {
    _id: 'new_1',
    productId: 'p1',
    price: 90,
    priceMode: 'fixed',
    staggeredCount: 1,
  },
  {
    _id: '42',
    productId: 'p2',
    price: 80,
    priceMode: 'fixed',
    staggeredCount: 1,
  },
  {
    _id: 'new_2',
    productId: 'p3',
    price: 70,
    priceMode: 'auto',
    staggeredCount: 1,
  },
];
const response = { products: { items: rows } } as ProductPriceList;

function setup(id: string | null, priceList: ProductPriceListUpdate = {}) {
  const onUpdateProducts = vi.fn(() => Promise.resolve());
  const preview = usePriceListPreview({
    entityId: ref(id),
    entityDataUpdate: ref(priceList),
    transformProductsForList: () => [],
    setupColumns: vi.fn(),
    onUpdateProducts,
    convertPriceModeToRuleField: () => 'price',
    getPriceListProduct: (productId, value, _mode, staggeredCount) => ({
      productId,
      ...(value !== null && { price: value }),
      staggeredCount,
    }),
  });
  return { ...preview, onUpdateProducts };
}

const withSelection: ProductPriceListUpdate = {
  productSelectionQuery: { include: [], exclude: [] },
};

describe('usePriceListPreview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    newPreview.mockResolvedValue(response);
    savedPreview.mockResolvedValue(response);
  });

  it('previews changes on a saved list by id', async () => {
    const { previewPriceList } = setup('pl1', withSelection);
    await previewPriceList();
    expect(priceListId).toHaveBeenCalledWith('pl1');
    expect(savedPreview).toHaveBeenCalledOnce();
    expect(newPreview).not.toHaveBeenCalled();
  });

  it('previews a new list without an id', async () => {
    const { previewPriceList, priceListProducts } = setup(null, withSelection);
    await previewPriceList();
    expect(newPreview).toHaveBeenCalledWith(
      withSelection,
      expect.any(Object),
      { fields: ['products', 'productinfo'] },
      { suppressErrorToast: true },
    );
    expect(priceListId).not.toHaveBeenCalled();
    expect(priceListProducts.value).toEqual(rows);
  });

  it('skips the preview without a selection query', async () => {
    const { previewPriceList } = setup(null);
    await previewPriceList();
    expect(newPreview).not.toHaveBeenCalled();
    expect(savedPreview).not.toHaveBeenCalled();
  });

  it('never hands back the made-up preview ids', async () => {
    const { previewPriceList, onUpdateProducts } = setup(null, withSelection);
    await previewPriceList(undefined, true, false);
    expect(onUpdateProducts).toHaveBeenCalledWith([
      { productId: 'p1', price: 90, staggeredCount: 1 },
      { _id: '42', productId: 'p2', price: 80, staggeredCount: 1 },
    ]);
  });

  it('leaves out rows the API prices itself, opted-out ones included', async () => {
    const modes = ['rule', 'auto', 'autoRule', 'autoForced'] as const;
    savedPreview.mockResolvedValue({
      products: {
        items: [
          ...modes.map((priceMode, i) => ({
            _id: String(i),
            productId: `p${i}`,
            price: 100,
            priceMode,
            staggeredCount: 10,
          })),
          rows[1],
        ],
      },
    } as ProductPriceList);
    const { previewPriceList, onUpdateProducts, priceListProducts } = setup(
      'pl1',
      withSelection,
    );
    await previewPriceList(undefined, true, false);
    expect(onUpdateProducts).toHaveBeenCalledWith([
      { _id: '42', productId: 'p2', price: 80, staggeredCount: 1 },
    ]);
    expect(priceListProducts.value).toHaveLength(5);
  });

  it('previews again once a running preview settles, for a call made meanwhile', async () => {
    let settleFirst!: (value: ProductPriceList) => void;
    newPreview.mockImplementationOnce(
      () => new Promise((resolve) => (settleFirst = resolve)),
    );
    const { previewPriceList, updateInProgress } = setup(null, withSelection);

    const first = previewPriceList('first');
    const second = previewPriceList('second');
    expect(newPreview).toHaveBeenCalledOnce();
    expect(updateInProgress.value).toBe(true);

    settleFirst(response);
    await second;
    await first;
    expect(newPreview).toHaveBeenCalledTimes(2);
    expect(toast).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'second' }),
    );
    expect(updateInProgress.value).toBe(false);
  });

  it('runs the calls made during a preview as one, keeping any product update', async () => {
    let settleFirst!: (value: ProductPriceList) => void;
    newPreview.mockImplementationOnce(
      () => new Promise((resolve) => (settleFirst = resolve)),
    );
    const { previewPriceList, onUpdateProducts } = setup(null, withSelection);

    const first = previewPriceList('first');
    const updating = previewPriceList(undefined, true, false);
    const last = previewPriceList('last');
    expect(updating).toBe(last);

    settleFirst(response);
    await Promise.all([first, last]);
    expect(newPreview).toHaveBeenCalledTimes(2);
    expect(onUpdateProducts).toHaveBeenCalledOnce();
    expect(toast).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'last' }),
    );
  });

  it('joins a queued preview for a call made as the running one settles', async () => {
    let settleFirst!: (value: ProductPriceList) => void;
    newPreview.mockImplementationOnce(
      () => new Promise((resolve) => (settleFirst = resolve)),
    );
    const { previewPriceList } = setup(null, withSelection);

    const first = previewPriceList('first');
    // Chained before the queued call, so it runs once the first preview
    // settles but before the queued run starts.
    const late = first.then(() => previewPriceList('late'));
    const queuedCall = previewPriceList('queued');

    settleFirst(response);
    await Promise.all([first, queuedCall, late]);
    expect(newPreview).toHaveBeenCalledTimes(2);
    expect(toast).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'late' }),
    );
  });
});
