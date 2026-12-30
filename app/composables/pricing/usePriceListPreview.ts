import type {
  PriceListProduct,
  PriceListProductList,
  ProductPriceListUpdate,
} from '#shared/types';
import { isPreviewId } from '#shared/utils/price-list-preview';
import { useToast } from '@/components/ui/toast/use-toast';

export interface UsePriceListPreviewOptions {
  /** Saved list to preview changes on; without it, previews a new list. */
  entityId: Ref<string | null>;
  entityDataUpdate: Ref<ProductPriceListUpdate>;
  transformProductsForList: (
    priceListProducts: PriceListProduct[],
    entityData: ProductPriceListUpdate,
  ) => PriceListProductList[];
  setupColumns: () => void;
  onUpdateProducts: (editedProducts: PriceListProduct[]) => Promise<void>;
  convertPriceModeToRuleField: (
    priceMode?: PriceListPriceMode,
  ) => PriceListRuleField | undefined;
  getPriceListProduct: (
    productId: string,
    value: number | null,
    priceMode: PriceListRuleField | undefined,
    staggeredCount: number,
  ) => PriceListProduct;
}

export interface UsePriceListPreviewReturnType {
  // State
  priceListProducts: Ref<PriceListProduct[]>;
  selectedProducts: Ref<PriceListProductList[]>;
  updateInProgress: Ref<boolean>;
  hasProductSelection: ComputedRef<boolean>;

  // Methods
  previewPriceList: (
    feedbackMessage?: string,
    updateProducts?: boolean,
    showFeedback?: boolean,
  ) => Promise<void>;
}

/**
 * Composable for managing priceList preview functionality and product state
 */
export function usePriceListPreview({
  entityId,
  entityDataUpdate,
  transformProductsForList,
  setupColumns,
  onUpdateProducts,
  convertPriceModeToRuleField,
  getPriceListProduct,
}: UsePriceListPreviewOptions): UsePriceListPreviewReturnType {
  const { t } = useI18n();
  const { toast } = useToast();
  const { geinsLogError } = useGeinsLog('composables/usePriceListPreview');
  const { batchQueryNoPagination } = useBatchQuery();
  const { productApi } = useGeinsRepository();

  // =====================================================================================
  // STATE
  // =====================================================================================
  const priceListProducts = ref<PriceListProduct[]>([]);
  const selectedProducts = ref<PriceListProductList[]>([]);
  const updateInProgress = ref(false);

  // =====================================================================================
  // COMPUTED PROPERTIES
  // =====================================================================================
  const hasProductSelection = computed(() => {
    return selectedProducts.value.length > 0;
  });

  // =====================================================================================
  // METHODS
  // =====================================================================================

  interface PreviewCall {
    feedbackMessage: string;
    updateProducts: boolean;
    showFeedback: boolean;
  }
  let running: Promise<void> | null = null;
  let queued: { call: PreviewCall; done: Promise<void> } | null = null;

  const previewPriceList = (
    feedbackMessage: string = t('price_list_preview_updated'),
    updateProducts: boolean = false,
    showFeedback: boolean = true,
  ): Promise<void> => {
    if (!entityDataUpdate.value.productSelectionQuery) return Promise.resolve();

    if (running) {
      // The draft changed after the running preview sent it, so preview once
      // more when it settles; calls meanwhile share that one run.
      const call: PreviewCall = {
        feedbackMessage,
        updateProducts: updateProducts || !!queued?.call.updateProducts,
        showFeedback,
      };
      if (queued) {
        queued.call = call;
        return queued.done;
      }
      const next: { call: PreviewCall; done: Promise<void> } = {
        call,
        done: running.then(() => {
          queued = null;
          running = null;
          const { call } = next;
          return previewPriceList(
            call.feedbackMessage,
            call.updateProducts,
            call.showFeedback,
          );
        }),
      };
      queued = next;
      return next.done;
    }

    running = runPreview(feedbackMessage, updateProducts, showFeedback).finally(
      () => {
        // A queued call takes over in its own callback a tick later; until
        // then, a new call joins it rather than starting a run of its own.
        if (!queued) running = null;
      },
    );
    return running;
  };

  const runPreview = async (
    feedbackMessage: string,
    updateProducts: boolean,
    showFeedback: boolean,
  ) => {
    try {
      updateInProgress.value = true;

      const id = entityId.value;
      const preview = id
        ? productApi.priceList.id(id).preview
        : productApi.priceList.preview;
      // Preview is a read-style POST with its own contextual error toast
      // below — opt out of the global toast to avoid a double.
      const previewPriceList = await preview(
        entityDataUpdate.value,
        batchQueryNoPagination.value,
        { fields: ['products', 'productinfo'] },
        { suppressErrorToast: true },
      );

      priceListProducts.value = previewPriceList.products?.items || [];

      if (updateProducts) {
        const editedProducts: PriceListProduct[] = priceListProducts.value
          .filter(
            (p) =>
              p.priceMode !== 'rule' &&
              p.priceMode !== 'auto' &&
              p.priceMode !== 'autoRule' &&
              // Sent back without a price, an opted-out row opts in again.
              p.priceMode !== 'autoForced',
          )
          .map((p) => {
            const priceMode = convertPriceModeToRuleField(p.priceMode);
            const value = priceMode
              ? Number(p[priceMode as keyof typeof p]) || null
              : null;
            const product = getPriceListProduct(
              p.productId,
              value,
              priceMode,
              p.staggeredCount ?? 0,
            );
            return {
              ...(!isPreviewId(p._id) && { _id: p._id }),
              ...product,
            };
          });

        await onUpdateProducts(editedProducts);
      }

      selectedProducts.value = transformProductsForList(
        priceListProducts.value,
        entityDataUpdate.value,
      );

      setupColumns();

      if (showFeedback) {
        toast({
          title: feedbackMessage,
          variant: 'positive',
        });
      }
    } catch (error) {
      geinsLogError('error fetching preview price list:', error);
      toast({
        title: t('error_updating_preview'),
        description: t('error_try_again'),
        variant: 'negative',
      });
    } finally {
      updateInProgress.value = false;
    }
  };

  return {
    // State
    priceListProducts,
    selectedProducts,
    updateInProgress,
    hasProductSelection,

    // Methods
    previewPriceList,
  };
}
