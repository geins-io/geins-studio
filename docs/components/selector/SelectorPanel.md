# `SelectorPanel`

A slide-over sheet that lets the user browse and select entities by ID, category, or brand. Used internally by [`SelectorSelection`](/components/selector/SelectorSelection) as the browse trigger.

## Features

- Generic over any type extending `SelectorEntity`
- Three browseable groups: entity IDs, category IDs, brand IDs (shown based on `mode`)
- Left-side nav switches active group; right-side shows live selected entities list
- Confirms selection with a "Save" button and reverts with "Cancel"
- Responsive: selected list collapses to a bottom drawer on mobile
- Takes the caller's own lists instead (`lists`), e.g. districts and companies, with locked rows and a warning above Save

## Usage

### Basic Usage

```vue
<script setup lang="ts">
import type {
  SelectorSelectionInternal,
  SelectorSelectionOption,
} from '#shared/types';
import { SelectorMode, SelectorEntityType } from '#shared/types';

const selection = ref<SelectorSelectionInternal>({ ids: [] });
const products = ref([
  /* ... */
]);

const options: SelectorSelectionOption[] = [
  { id: 'product', group: 'ids', label: 'Products' },
];

const onSave = (updated: SelectorSelectionInternal) => {
  selection.value = updated;
};
</script>

<template>
  <SelectorPanel
    :selection="selection"
    :mode="SelectorMode.Advanced"
    :options="options"
    entity-key="product"
    :entities="products"
    @save="onSave"
  >
    <!-- trigger element -->
    <Button>Browse</Button>
  </SelectorPanel>
</template>
```

### Other lists

Pass `lists` to browse something other than products, categories and brands. Each one is a table with its own columns, and its picks live in `selection.lists` under its `id`. Give every list an option in the `lists` group.

```vue
<script setup lang="ts">
import type { SelectorList, SelectorSelectionInternal } from '#shared/types';

const { getColumns } = useColumns<District>();
const selection = ref<SelectorSelectionInternal>({ lists: { district: [] } });

const lists = computed<SelectorList[]>(() => [
  {
    id: 'district',
    rows: districts.value,
    columns: getColumns(districts.value, { selectable: true }),
  },
]);
const options = [{ id: 'district', group: 'lists', label: t('district', 2) }];
</script>

<template>
  <SelectorPanel
    :selection="selection"
    :mode="SelectorMode.Simple"
    :options="options"
    :lists="lists"
    entity-key="district"
    @save="selection = $event"
  >
    <Button>Browse</Button>
  </SelectorPanel>
</template>
```

- A row in `fixedIds` is ticked and locked. So is a row `isCovered` says another pick gives, going by the unsaved picks; saving drops it as a pick of its own, unless it's fixed. Say why a row in `fixedIds` is locked with [`columnLocks`](/composables/useColumns.md#columnlocks) in the list's `getColumns`. It doesn't know the unsaved picks, so a covered row says it in a cell instead (`row.getCanSelect()`), like "Through {district}" in the reference below.
- With `lists`, every open starts from `selection` on the first list. Without it, only Cancel resets the picks.

[`SalesOrganizationGrants`](/components/sales-organization/SalesOrganizationGrants) is the reference.

## Props

### `selection`

```ts
selection: SelectorSelectionInternal;
```

- **Type:** `SelectorSelectionInternal`
- **Required:** yes
- **Description:** Current selection passed in; the panel keeps an internal copy and only applies it on "Save".

### `mode`

```ts
mode: SelectorMode;
```

- **Type:** `SelectorMode`
- **Required:** yes
- **Description:** Determines which tabs/groups are visible in the panel.

### `currency`

```ts
currency?: string
```

- **Type:** `string`
- **Description:** ISO currency code forwarded for future price-based selection.

### `options`

```ts
options: SelectorSelectionOption[]
```

- **Type:** `SelectorSelectionOption[]`
- **Required:** yes
- **Description:** Array of navigation tabs. Each item maps an `id` to a `group` key in `SelectorSelectionInternal`.

### `entityKey`

```ts
entityKey: string;
```

- **Type:** `string`
- **Required:** yes
- **Description:** Singular entity name used in the sheet title and table labels.

### `entities`

```ts
entities?: T[]
```

- **Type:** `T[]` where `T extends SelectorEntity`
- **Default:** `[]`
- **Description:** Full entity pool displayed in the table. Not used with `lists`.

### `entityType`

```ts
entityType?: SelectorEntityType
```

- **Type:** `SelectorEntityType`
- **Default:** `SelectorEntityType.Product`
- **Description:** Switches column layout and sub-row expansion for SKU-type entities.

### `lists`

```ts
lists?: SelectorList[]
```

- **Type:** `SelectorList[]`
- **Description:** The caller's own lists, for the options in the `lists` group. See [Other lists](#other-lists).

### `saveWarning`

```ts
saveWarning?: (selection: SelectorSelectionInternal) => string | undefined
```

- **Type:** `(selection: SelectorSelectionInternal) => string | undefined`
- **Description:** Gets the unsaved picks; the text it returns shows as a warning above Save.

## Events

### `save`

```ts
(event: 'save', selection: SelectorSelectionInternal): void
```

Emitted when the user confirms the selection. Parent should replace its selection ref with the emitted value.

## Slots

### default

The trigger element that opens the sheet (wrapped in `SheetTrigger as-child`). Typically a `<Button>`.

## Type Definitions

```ts
interface SelectorSelectionOption {
  id: SelectorSelectionOptionsId;
  group: string;
  label: string;
}

enum SelectorEntityType {
  Product = 'product',
  Sku = 'sku',
}

interface SelectorList<T> {
  id: SelectorSelectionOptionsId; // key in `selection.lists`, entity name in labels
  rows: T[]; // with a `name`; build without the picks: a new array sends the table to page 1
  columns: ColumnDef<T>[]; // from `getColumns()`, with `selectable`
  searchableFields?: Extract<keyof T, string>[]; // shown columns; defaults to the name
  fixedIds?: string[]; // picks nobody can remove
  isCovered?: (row: T, picks: SelectorListPicks) => boolean; // another pick gives it
  tagLabel?: (count: number) => string; // one tag for all the picks
}
```

## Dependencies

- shadcn-vue [`Sheet`](/components/shadcn-vue) — slide-over container
- [`TableView`](/components/table/TableView) — entity browsing table
- [`Feedback`](/components/Feedback) — the warning above Save
- [`SelectorQuickAdd`](/components/selector/SelectorQuickAdd) — omitted here; lives in `SelectorHeader`
