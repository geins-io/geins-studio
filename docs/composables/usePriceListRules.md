# `usePriceListRules`

The `usePriceListRules` composable provides comprehensive management for global price list rules, including base pricing rules and quantity-level pricing. It handles rule application, updates, and removal with proper state management and user prompts for overwrite scenarios.

:::warning NOTE
This composable is specifically designed to work alongside other price list management composables, like [`usePriceListPreview`](usePriceListPreview.md) and [`usePriceListVolumePricing`](usePriceListVolumePricing.md).
:::

## Features

- **Global rule management** with base pricing and volume pricing
- **Rule application and overwriting** with user confirmation prompts
- **Computed state tracking** for rule modes and percentages
- **Asynchronous rule updates** with error handling and user feedback

## Usage

### Basic Usage

```ts
const {
  globalRules,
  baseRule,
  baseRuleText,
  applyBaseRule,
  removeBaseRule,
  applyRule,
  removeRule,
} = usePriceListRules({
  entityDataUpdate,
  editedProducts,
  priceListProducts,
  previewPriceList,
});

// Apply a global margin rule
await applyBaseRule(25, 'margin');

// Apply a price break rule
await applyRule({
  quantity: 10,
  discountPercent: 15,
  global: true,
});
```

## Options

### `UsePriceListRulesOptions`

```ts
interface UsePriceListRulesOptions {
  entityDataUpdate: Ref<ProductPriceListUpdate>;
  editedProducts: Ref<PriceListProduct[]>;
  priceListProducts: Ref<PriceListProduct[]>;
  previewPriceList: (message?: string) => Promise<void>;
}
```

- **`entityDataUpdate`**: Reactive reference to the price list entity being updated
- **`editedProducts`**: The editor's manual rows, which [`usePriceListEditor`](usePriceListEditor.md) syncs into `entityDataUpdate.products`. Overwrites reset rows here, so the next price edit keeps the reset.
- **`priceListProducts`**: The last preview's rows, from [`usePriceListPreview`](usePriceListPreview.md). Overwrites read the opted-out (`autoForced`) products from it.
- **`previewPriceList`**: Function to refresh the price list preview with optional feedback message

## Properties and Methods

### `globalRules`

```ts
const globalRules: Ref<PriceListRule[]>;
```

Reactive array containing all global price list rules.

### `baseRuleLoading`

```ts
const baseRuleLoading: Ref<boolean>;
```

Loading state for base rule operations.

### `volumePricingLoading`

```ts
const volumePricingLoading: Ref<boolean>;
```

Loading state for price break rule operations.

### `quantityLevelRules`

```ts
const quantityLevelRules: ComputedRef<PriceListRule[]>;
```

Filtered array of rules excluding the base rule (quantity !== 1).

### `baseRule`

```ts
const baseRule: ComputedRef<PriceListRule | undefined>;
```

The base pricing rule with quantity = 1, if it exists.

### `baseRuleMode`

```ts
const baseRuleMode: ComputedRef<'margin' | 'discount' | null>;
```

The pricing mode of the base rule ('margin' or 'discount').

### `baseRulePercentage`

```ts
const baseRulePercentage: ComputedRef<number | null>;
```

The percentage value of the base rule.

### `baseRuleText`

```ts
const baseRuleText: ComputedRef<string>;
```

Human-readable description of the current base rule.

### `applyBaseRule`

```ts
applyBaseRule(percentage: number, mode: PriceListRuleMode): Promise<void>
```

Applies a global base pricing rule.

- **Parameters**:
  - `percentage`: The percentage value for the rule
  - `mode`: The pricing mode ('margin', 'discount', 'fixed', 'auto')
- **Behavior**: Creates or updates the quantity=1 global rule
- **Side effects**: Updates entity rules and triggers preview refresh

### `applyBaseRuleAndOverwrite`

```ts
applyBaseRuleAndOverwrite(percentage: number, mode: PriceListRuleMode): Promise<void>
```

Applies a base rule with option to overwrite existing product-specific pricing.

- **Parameters**: Same as `applyBaseRule`
- **Behavior**: Shows confirmation prompt if products exist, then applies rule
- **Prompt management**: Uses `overwriteBaseRulePromptVisible` state

### `removeBaseRule`

```ts
removeBaseRule(): Promise<void>
```

Removes the current base pricing rule.

- **Behavior**: Filters out quantity=1 rules and updates entity
- **Feedback**: Provides descriptive removal message

### `applyRule`

```ts
applyRule(rule: PriceListRule): Promise<void>
```

Applies or updates a quantity-level pricing rule.

- **Parameters**:
  - `rule`: Complete rule object with quantity, pricing, and metadata
- **Behavior**: Updates existing rule or adds new one based on matching logic
- **Matching**: Uses internal ID, external ID, or quantity for rule identification

### `applyAndOverwriteRule`

```ts
applyAndOverwriteRule(rule: PriceListRule): Promise<void>
```

Applies a quantity rule with option to overwrite existing product-specific pricing.

- **Parameters**: Same as `applyRule`
- **Prompt management**: Uses `overwriteLevelsPromptVisible` state

### `removeRule`

```ts
removeRule(rule: PriceListRule): Promise<void>
```

Removes a specific quantity-level rule.

- **Parameters**:
  - `rule`: Rule to remove (matched by ID or quantity)
- **Behavior**: Filters rule from global rules array

### `updateEntityRules`

```ts
updateEntityRules(): Promise<void>
```

Synchronizes global rules with the entity data structure.

- **Behavior**:
  - Cleans internal IDs from rules
  - Preserves existing quantity=1 rules when appropriate
  - Updates `entityDataUpdate.value.rules`

### `cleanRulesForEntityData`

```ts
cleanRulesForEntityData(rules: PriceListRule[]): PriceListRule[]
```

Helper method that cleans rules for entity data storage.

- **Parameters**:
  - `rules`: Array of rules to clean
- **Behavior**: Removes internal IDs and keeps only essential fields (\_id, quantity, margin, discountPercent, price)

### `overwriteProducts`

```ts
overwriteProducts(staggeredCount: number, previousQuantity?: number): Promise<void>
```

Removes product-specific pricing for a given price break.

- **Parameters**:
  - `staggeredCount`: The price break to clear pricing for
  - `previousQuantity`: The quantity the rule moves from, if it moves
- **Behavior**: Replaces the `editedProducts` rows at that price break with bare `{ productId, staggeredCount }` rows, which reset them to the rule. It writes `editedProducts`, not `entityDataUpdate.products`: the editor syncs its rows into the draft, so a draft-only reset would be undone by the next price edit. Products opted out of the rule, at either quantity, are opted back in (`optInPriceListProducts`).

### `overwriteBaseRulePromptVisible`

```ts
const overwriteBaseRulePromptVisible: Ref<boolean>;
```

Controls visibility of base rule overwrite confirmation dialog.

### `overwriteLevelsPromptVisible`

```ts
const overwriteLevelsPromptVisible: Ref<boolean>;
```

Controls visibility of price break overwrite confirmation dialog.

### `removeBaseRulePromptVisible`

```ts
const removeBaseRulePromptVisible: Ref<boolean>;
```

Controls visibility of base rule removal confirmation dialog.

### `currentOverwriteQuantity`

```ts
const currentOverwriteQuantity: Ref<number>;
```

Tracks the price break being overwritten for prompt context.

### `overwriteContinueAction`

```ts
const overwriteContinueAction: Ref<() => void>;
```

Stores the continuation function for confirmed overwrite operations.

## Type Definitions

```ts
interface PriceListRule {
  _id?: string;
  internalId?: string;
  quantity?: number;
  margin?: number;
  discountPercent?: number;
  price?: number;
  applied?: boolean;
  global?: boolean;
  lastFieldChanged?: PriceListRuleField;
}

type PriceListRuleMode = 'margin' | 'discount' | 'fixed' | 'auto';
```
