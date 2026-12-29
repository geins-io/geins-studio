# `SelectorSelection`

Full selection display panel for a single include-or-exclude axis. Shows the current selection as tag groups (categories, brands, price, stock, IDs) with inline remove buttons and a "Browse" button that opens [`SelectorPanel`](/components/selector/SelectorPanel).

## Features

- Two-way v-model binding for the full `SelectorSelectionInternal` object
- Renders tag rows per selection type with [`SelectorTags`](/components/selector/SelectorTags) + [`SelectorTag`](/components/selector/SelectorTag)
- Linking words between groups (e.g. "and also", "or also") via [`SelectorLinkingWord`](/components/selector/SelectorLinkingWord)
- When multiple condition types are active, shows an AND/OR `RadioGroup` toggle
- `noSelectionLabel` adapts to `selectionStrategy` (shows "All products" vs "No products")
- Filters nav tabs based on `mode` (Simple hides category/brand)
- Shows the caller's own lists instead (`lists`), e.g. districts and companies

## Usage

### Basic Usage

```vue
<script setup lang="ts">
import type { SelectorSelectionInternal } from '#shared/types';
import {
  SelectorMode,
  SelectorSelectionType,
  SelectorSelectionStrategy,
} from '#shared/types';

const selection = defineModel<SelectorSelectionInternal>('selection', {
  required: true,
});
</script>

<template>
  <SelectorSelection
    v-model:selection="selection"
    :type="SelectorSelectionType.Include"
    :mode="SelectorMode.Advanced"
    entity-key="product"
    :entities="products"
  />
</template>
```

### Other lists

Pass `lists` to select something other than products, categories and brands. The picks live in `selection.lists` by list `id`, and Browse gets the same lists; see [`SelectorPanel`](/components/selector/SelectorPanel#other-lists) for what a list holds.

```vue
<SelectorSelection
  v-model:selection="selection"
  :type="SelectorSelectionType.Include"
  :mode="SelectorMode.Simple"
  :lists="lists"
  :browse-disabled="loading"
  entity-key="company"
>
  <template #empty>{{ $t('sales_organisations.grants_empty') }}</template>
</SelectorSelection>
```

Every pick gets a tag, joined by "or", with "and also" between the lists. A list with a `tagLabel` gets one tag for all its picks, whose remove takes them all. A pick in `fixedIds` can't be removed.

## Props

### `currency`

```ts
currency?: string
```

- **Type:** `string`
- **Description:** ISO currency code shown in price condition tags.

### `type`

```ts
type: SelectorSelectionType;
```

- **Type:** `SelectorSelectionType`
- **Required:** yes
- **Description:** `Include` or `Exclude` — controls the section heading label.

### `entityKey`

```ts
entityKey: string;
```

- **Type:** `string`
- **Required:** yes
- **Description:** Singular entity name used in labels and empty-state text.

### `mode`

```ts
mode: SelectorMode;
```

- **Type:** `SelectorMode`
- **Required:** yes
- **Description:** Forwarded to `SelectorPanel` to control visible tabs.

### `entities`

```ts
entities?: SelectorEntity[]
```

- **Type:** `SelectorEntity[]`
- **Default:** `[]`
- **Description:** Entity pool forwarded to `SelectorPanel`. Not used with `lists`.

### `selectionStrategy`

```ts
selectionStrategy?: SelectorSelectionStrategy
```

- **Type:** `SelectorSelectionStrategy`
- **Description:** Affects the "no selection" label — `All` shows "All products", `None` shows "No products".

### `disabled`

```ts
disabled?: boolean
```

- **Type:** `boolean`
- **Default:** `false`
- **Description:** View-only. Hides the Browse button (and its `SelectorPanel`), makes the tags non-removable and disables the and/or condition.

### `lists`

```ts
lists?: SelectorList[]
```

- **Type:** `SelectorList[]`
- **Description:** The caller's own lists, instead of products, categories and brands. See [Other lists](#other-lists).

### `browseDisabled`

```ts
browseDisabled?: boolean
```

- **Type:** `boolean`
- **Default:** `false`
- **Description:** Turns Browse off while its lists load; the tags stay removable.

### `saveWarning`

```ts
saveWarning?: (selection: SelectorSelectionInternal) => string | undefined
```

- **Type:** `(selection: SelectorSelectionInternal) => string | undefined`
- **Description:** Forwarded to `SelectorPanel`: what to warn about above its Save.

## Slots

### `empty`

Replaces the "All products" / "No products" tag when nothing is selected.

## Model

### `selection`

```ts
v-model:selection="value"  // SelectorSelectionInternal
```

The full internal selection object including `ids`, `categoryIds`, `brandIds`, `price`, `stock`, and `condition`, or `lists` for the caller's own lists.

## Type Definitions

```ts
enum SelectorSelectionType {
  Include = 'include',
  Exclude = 'exclude',
}

enum SelectorMode {
  Simple = 'simple',
  Advanced = 'advanced',
}
```

## Dependencies

- [`SelectorPanel`](/components/selector/SelectorPanel)
- [`SelectorTags`](/components/selector/SelectorTags)
- [`SelectorTag`](/components/selector/SelectorTag)
- [`SelectorTagLink`](/components/selector/SelectorTagLink)
- [`SelectorLinkingWord`](/components/selector/SelectorLinkingWord)
- [`ContentHeading`](/components/content/ContentHeading)
- shadcn-vue [`RadioGroup`](/components/shadcn-vue)

## Example

Typical usage inside a price-list or promotion entity edit page where include and exclude panels appear side by side:

```vue
<template>
  <SelectorSelection
    v-model:selection="inclusion"
    :type="SelectorSelectionType.Include"
    :mode="SelectorMode.Advanced"
    entity-key="product"
    :entities="products"
    :selection-strategy="SelectorSelectionStrategy.All"
  />
  <SelectorSelection
    v-model:selection="exclusion"
    :type="SelectorSelectionType.Exclude"
    :mode="SelectorMode.Advanced"
    entity-key="product"
    :entities="products"
  />
</template>
```
