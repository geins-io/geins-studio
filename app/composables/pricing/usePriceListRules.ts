import type {
  PriceListProduct,
  PriceListRule,
  PriceListRuleMode,
  ProductPriceListUpdate,
} from '#shared/types';
import { useToast } from '@/components/ui/toast/use-toast';

export interface UsePriceListRulesOptions {
  entityDataUpdate: Ref<ProductPriceListUpdate>;
  /** The editor's manual rows, which it syncs into `entityDataUpdate.products`. */
  editedProducts: Ref<PriceListProduct[]>;
  /** The last preview's rows, which hold the products opted out of a rule. */
  priceListProducts: Ref<PriceListProduct[]>;
  previewPriceList: (message?: string) => Promise<void>;
}

export interface UsePriceListRulesReturnType {
  // State
  globalRules: Ref<PriceListRule[]>;
  baseRuleLoading: Ref<boolean>;
  volumePricingLoading: Ref<boolean>;

  // Computed
  quantityLevelRules: ComputedRef<PriceListRule[]>;
  baseRule: ComputedRef<PriceListRule | undefined>;
  baseRuleMode: ComputedRef<'margin' | 'discount' | null>;
  baseRulePercentage: ComputedRef<number | null>;
  baseRuleText: ComputedRef<string>;

  // Methods
  applyBaseRule: (percentage: number, mode: PriceListRuleMode) => Promise<void>;
  applyBaseRuleAndOverwrite: (
    percentage: number,
    mode: PriceListRuleMode,
  ) => Promise<void>;
  removeBaseRule: () => Promise<void>;
  applyRule: (rule: PriceListRule) => Promise<void>;
  applyAndOverwriteRule: (rule: PriceListRule) => Promise<void>;
  removeRule: (rule: PriceListRule) => Promise<void>;
  updateEntityRules: () => Promise<void>;

  // Prompt state
  overwriteBaseRulePromptVisible: Ref<boolean>;
  overwriteLevelsPromptVisible: Ref<boolean>;
  currentOverwriteQuantity: Ref<number>;
  overwriteContinueAction: Ref<() => void>;
  removeBaseRulePromptVisible: Ref<boolean>;
}

/**
 * Composable for managing global price list rules and base pricing logic
 */
export function usePriceListRules({
  entityDataUpdate,
  editedProducts,
  priceListProducts,
  previewPriceList,
}: UsePriceListRulesOptions): UsePriceListRulesReturnType {
  const { t } = useI18n();
  const { toast } = useToast();
  const { geinsLogError } = useGeinsLog('composables/usePriceListRules');

  // =====================================================================================
  // STATE
  // =====================================================================================
  const globalRules = ref<PriceListRule[]>([]);
  const baseRuleLoading = ref<boolean>(false);
  const volumePricingLoading = ref<boolean>(false);

  // Prompt state
  const overwriteBaseRulePromptVisible = ref(false);
  const overwriteLevelsPromptVisible = ref(false);
  const currentOverwriteQuantity = ref<number>(1);
  const overwriteContinueAction = ref(() => {});
  const removeBaseRulePromptVisible = ref(false);

  // =====================================================================================
  // COMPUTED PROPERTIES
  // =====================================================================================

  // Computed property to get only volume pricing (exclude base rule with quantity 1)
  const quantityLevelRules = computed(() => {
    return globalRules.value.filter((rule) => rule.quantity !== 1);
  });

  const baseRule = computed(() => {
    return globalRules.value.find((rule) => rule.quantity === 1);
  });

  const baseRuleMode = computed(() => {
    if (!baseRule.value) return null;
    return baseRule.value.margin !== undefined && baseRule.value.margin !== null
      ? 'margin'
      : 'discount';
  });

  const baseRulePercentage = computed(() => {
    if (!baseRule.value) return null;
    return baseRuleMode.value === 'margin'
      ? (baseRule.value.margin ?? null)
      : (baseRule.value.discountPercent ?? null);
  });

  const baseRuleText = computed(() => {
    if (!baseRule.value) return '';
    return t('pricing.rule_applied_globally', {
      percentage: baseRulePercentage.value,
      mode: baseRuleMode.value,
    });
  });

  // =====================================================================================
  // METHODS
  // =====================================================================================

  const applyBaseRule = async (
    percentage: number,
    mode: PriceListRuleMode,
  ): Promise<void> => {
    baseRuleLoading.value = true;
    try {
      // Create global rule for quantity 1
      const globalRule: PriceListRule = {
        quantity: 1,
        global: true,
        ...(mode === 'margin'
          ? { margin: percentage }
          : { discountPercent: percentage }),
      };

      if (baseRule.value) {
        globalRule._id = baseRule.value._id;
      }

      globalRules.value = globalRules.value.filter(
        (rule) => rule.quantity !== 1,
      );
      globalRules.value.push(globalRule);

      await updateEntityRules();
      await previewPriceList(
        t('pricing.rule_applied_globally', { percentage, mode }),
      );
    } catch (error) {
      geinsLogError('error applying base rule:', error);
      toast({
        title: t('pricing.error_applying_base_rule'),
        description: t('error_try_again'),
        variant: 'negative',
      });
    } finally {
      baseRuleLoading.value = false;
    }
  };

  const applyBaseRuleAndOverwrite = async (
    percentage: number,
    mode: PriceListRuleMode,
  ): Promise<void> => {
    if (entityDataUpdate.value.products) {
      overwriteBaseRulePromptVisible.value = true;
      overwriteContinueAction.value = async () => {
        overwriteBaseRulePromptVisible.value = false;
        await overwriteProducts(1);
        await applyBaseRule(percentage, mode);
      };
      return;
    }
    await applyBaseRule(percentage, mode);
  };

  const removeBaseRule = async () => {
    if (!baseRule.value) return;
    const feedback = t('pricing.rule_removed', {
      percentage: baseRulePercentage.value,
      mode: baseRuleMode.value,
    });
    globalRules.value = globalRules.value.filter((rule) => rule.quantity !== 1);
    entityDataUpdate.value.rules = cleanRulesForEntityData(globalRules.value);
    removeBaseRulePromptVisible.value = false;
    await previewPriceList(feedback);
  };

  const applyRule = async (rule: PriceListRule): Promise<void> => {
    volumePricingLoading.value = true;
    let ruleIndex = -1;
    try {
      // Find existing rule index by internal ID first, then by _id
      const existingRuleIndex = globalRules.value.findIndex(
        (r) =>
          (rule.internalId && r.internalId === rule.internalId) ||
          (rule._id && r._id === rule._id) ||
          r.quantity === rule.quantity,
      );

      if (existingRuleIndex !== -1) {
        // Update existing rule
        globalRules.value[existingRuleIndex] = { ...rule };
        ruleIndex = existingRuleIndex;
      } else {
        // Add new rule
        globalRules.value.push({ ...rule });
        ruleIndex = globalRules.value.length - 1;
      }

      await updateEntityRules();
      await previewPriceList(t('pricing.volume_pricing_applied_globally'));
    } catch (error) {
      geinsLogError('error applying rules:', error);
      toast({
        title: t('pricing.error_applying_volume_pricing'),
        description: t('error_try_again'),
        variant: 'negative',
      });
    } finally {
      volumePricingLoading.value = false;
      const ruleToUpdate = globalRules.value[ruleIndex];
      if (ruleToUpdate) {
        ruleToUpdate.applied = true;
      }
    }
  };

  const applyAndOverwriteRule = async (rule: PriceListRule): Promise<void> => {
    if (entityDataUpdate.value.products) {
      currentOverwriteQuantity.value = Number(rule.quantity);
      overwriteLevelsPromptVisible.value = true;
      // The rule's opted-out rows are still at the quantity it moves from.
      const previousQuantity = globalRules.value.find(
        (r) =>
          (rule.internalId && r.internalId === rule.internalId) ||
          (rule._id && r._id === rule._id),
      )?.quantity;
      overwriteContinueAction.value = async () => {
        overwriteLevelsPromptVisible.value = false;
        await overwriteProducts(
          currentOverwriteQuantity.value,
          previousQuantity,
        );
        await applyRule(rule);
      };
      return;
    }
    await applyRule(rule);
  };

  const removeRule = async (rule: PriceListRule): Promise<void> => {
    globalRules.value = globalRules.value.filter(
      (r) =>
        !(
          (rule.internalId && r.internalId === rule.internalId) ||
          (rule._id && r._id === rule._id) ||
          (r.quantity === rule.quantity && !rule.internalId && !rule._id)
        ),
    );
    await updateEntityRules();
    await previewPriceList(t('pricing.price_break_removed'));
  };

  const updateEntityRules = async (): Promise<void> => {
    // Preserve existing quantity 1 rule if it exists and isn't in newRules
    const existingQuantity1Rule = entityDataUpdate.value.rules?.find(
      (rule) => rule.quantity === 1,
    );
    const hasQuantity1InNewRules = globalRules.value.some(
      (rule) => rule.quantity === 1,
    );

    // Start with globalRules and remove internal IDs
    const newRules: PriceListRule[] = globalRules.value.map((rule) => {
      const { internalId, ...cleanRule } = rule;
      return {
        ...cleanRule,
        global: true,
        ...(rule.price && { price: rule.price }),
        ...(rule.margin && { margin: rule.margin }),
        ...(rule.discountPercent && { discountPercent: rule.discountPercent }),
      };
    });

    // Add back the quantity 1 rule if it existed and wasn't replaced
    if (existingQuantity1Rule && !hasQuantity1InNewRules) {
      newRules.push(existingQuantity1Rule);
    }

    entityDataUpdate.value.rules = cleanRulesForEntityData(newRules);
  };

  const cleanRulesForEntityData = (rules: PriceListRule[]): PriceListRule[] => {
    return rules.map((rule) => {
      const { _id, quantity, margin, discountPercent, price } = rule;
      return {
        _id,
        quantity,
        ...(!!margin && { margin }),
        ...(!!discountPercent && { discountPercent }),
        ...(!!price && { price }),
      };
    });
  };

  const overwriteProducts = async (
    staggeredCount: number,
    previousQuantity: number = staggeredCount,
  ) => {
    // A bare row resets to the rule. Reset the editor's rows, not the draft:
    // the editor syncs its rows into the draft, so a draft-only reset was
    // undone by the next price edit.
    const resetProducts = editedProducts.value.map((product) => {
      // A delete by `_id` already opts the product in.
      const optsIn = product.delete && product._id;
      if (product.staggeredCount === staggeredCount && !optsIn) {
        return {
          productId: product.productId,
          staggeredCount: product.staggeredCount,
        };
      }
      return product;
    });
    editedProducts.value = optInPriceListProducts(
      resetProducts,
      priceListProducts.value.filter(
        (product) =>
          product.priceMode === 'autoForced' &&
          (product.staggeredCount === staggeredCount ||
            product.staggeredCount === previousQuantity),
      ),
    );
  };

  return {
    // State
    globalRules,
    baseRuleLoading,
    volumePricingLoading,

    // Computed
    quantityLevelRules,
    baseRule,
    baseRuleMode,
    baseRulePercentage,
    baseRuleText,

    // Methods
    applyBaseRule,
    applyBaseRuleAndOverwrite,
    removeBaseRule,
    applyRule,
    applyAndOverwriteRule,
    removeRule,
    updateEntityRules,

    // Prompt state
    overwriteBaseRulePromptVisible,
    overwriteLevelsPromptVisible,
    currentOverwriteQuantity,
    overwriteContinueAction,
    removeBaseRulePromptVisible,
  };
}
