# `usePriceListPreview`

The `usePriceListPreview` composable manages price list preview functionality, handling product fetching, transformation, and state management for price list preview operations. It provides a clean interface for updating and displaying price list products with proper error handling and user feedback.

:::warning NOTE
This composable is specifically designed to work alongside other price list management composables, like [`usePriceListRules`](usePriceListRules.md) and [`usePriceListVolumePricing`](usePriceListVolumePricing.md).
:::

## Features

- **Price list preview generation** with product fetching and transformation
- **Saved or new lists** — previews changes on a saved list by `entityId`, or a list that doesn't exist yet when `entityId` is `null`
- **Product state management** with reactive updates
- **Custom pricing preservation** during product updates
- **Loading states and error handling** with user-friendly feedback
- **Flexible feedback options** for different update scenarios
- **Overlapping calls** run once more after the running preview, so an edit made meanwhile is never dropped

## Usage

### Basic Usage

```ts
const {
  selectedProducts,
  hasProductSelection,
  previewPriceList,
  updateInProgress,
} = usePriceListPreview({
  entityId,
  entityDataUpdate,
  transformProductsForList,
  setupColumns,
  onUpdateProducts,
  convertPriceModeToRuleField,
  getPriceListProduct,
});

// Generate a preview
await previewPriceList('Products updated successfully');
```

## Options

### `UsePriceListPreviewOptions`

```ts
interface UsePriceListPreviewOptions {
  entityId: Ref<string | null>;
  entityDataUpdate: Ref<ProductPriceListUpdate>;
  transformProductsForList: (
    priceListProducts: PriceListProduct[],
    entityData: ProductPriceList,
  ) => PriceListProductList[];
  setupColumns?: () => void; // Optional callback for setting up columns
  onUpdateProducts?: (filteredProducts: PriceListProduct[]) => Promise<void>; // Handle product updates
  convertPriceModeToRuleField?: (
    priceMode: PriceListPriceMode | undefined,
  ) => PriceListRuleField | undefined; // Price mode conversion
  getPriceListProduct?: (
    productId: string,
    value: number | null,
    priceMode: PriceListRuleField | undefined,
    staggeredCount: number,
  ) => PriceListProduct;
}
```

- **`entityId`**: Reactive reference to the saved price list's ID. `null` previews a new list (e.g. a company's own list before "Save company" creates it)
- **`entityDataUpdate`**: Reactive reference to the price list entity being updated
- **`transformProductsForList`**: Function to transform raw products into display format
- **`setupColumns`**: Callback function for setting up table columns
- **`onUpdateProducts`**: Handler for updating products during preview
- **`convertPriceModeToRuleField`**: Function to convert price mode to rule field
- **`getPriceListProduct`**: Function to create price list product objects

## Properties and Methods

### `priceListProducts`

```ts
const priceListProducts: Ref<PriceListProduct[]>;
```

Raw price list products fetched from the API.

### `selectedProducts`

```ts
const selectedProducts: Ref<PriceListProductList[]>;
```

Transformed products ready for display in tables or lists.

### `updateInProgress`

```ts
const updateInProgress: Ref<boolean>;
```

Loading state indicating whether a preview update is in progress.

### `hasProductSelection`

```ts
const hasProductSelection: ComputedRef<boolean>;
```

Indicates whether any products are currently selected/available in the preview.

### `previewPriceList`

```ts
previewPriceList(
  feedbackMessage?: string,
  updateProducts?: boolean,
  showFeedback?: boolean,
): Promise<void>
```

Generates a price list preview by fetching products based on the current selection query and rules. Does nothing without `entityDataUpdate.productSelectionQuery`.

A call made while a preview runs (a second row edit, say) changed the draft after the running preview sent it, so it previews once more when that one settles. Every call made meanwhile shares that one run: the last call's `feedbackMessage` and `showFeedback` win, and `updateProducts` is kept if any of them asked for it. The promise settles once the preview that includes the call does, so it's safe to clear per-call state (loaders) on it. It never rejects: a failed preview shows its error toast and resolves.

- **Endpoint**: `productApi.priceList.id(entityId).preview(...)` (`POST /product/pricelist/{id}/preview`) for a saved list, `productApi.priceList.preview(...)` (`POST /product/pricelist/preview`) when `entityId` is `null`. Both send `{ priceList: entityDataUpdate, batchQuery }`.
- **Parameters**:
  - `feedbackMessage`: Custom message to show on successful update (default: "Price list preview updated")
  - `updateProducts`: Whether to update the entity's product list (default: false). Rows the preview made up carry `new_`-prefixed ids; those are dropped (`isPreviewId` from `#shared/utils/price-list-preview`), because create and update fail on them. Rows the API prices itself (`rule`, `auto`, `autoRule`, `autoForced`) are left out: an `autoForced` row sent back without a price would opt the product in to its rule again
  - `showFeedback`: Whether to show toast notifications (default: true)
