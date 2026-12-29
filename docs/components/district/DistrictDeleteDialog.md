# `DistrictDeleteDialog`

`DistrictDeleteDialog` is the delete dialog for a sales district. [`useSalesDistrictDelete`](/composables/useSalesDistrictDelete.md) decides which form it takes before it opens.

## Features

- **Refused** (`block` set) — an alert titled "Can't delete district" that explains why, with only a Close button:
  - `read_only` — maintained in its source system (e.g. Monitor)
  - `has_companies` — names how many companies have to be moved out first
  - `read_only_grant` — a rep holds it through a grant another system maintains
- **Confirm** (`block` is `null`) — [`DialogDelete`](/components/dialog/DialogDelete) saying the district is deleted and who loses it ("2 sales organisations and 1 sales rep will lose it"), with a red Delete button

## Usage

```vue
<script setup lang="ts">
const {
  open,
  district,
  block,
  holders,
  deleting,
  requestDelete,
  confirmDelete,
} = useSalesDistrictDelete();
</script>

<template>
  <DistrictDeleteDialog
    v-model:open="open"
    :district="district"
    :block="block"
    :holders="holders"
    :loading="deleting"
    @confirm="confirmDelete"
  />
</template>
```

## Props

### `district`

```ts
district?: SalesDistrictSummary;
```

The district being deleted (name, source, `accountCount`).

### `block`

```ts
block: SalesDistrictDeleteBlock | null;
```

Why the delete is refused, from `getDistrictDeleteBlock` (`#shared/utils/sales-district`).

### `holders`

```ts
holders?: SalesDistrictHolders;
```

The organisations and reps that lose the district. Left out, the confirm names no one.

### `loading`

```ts
loading: boolean;
```

Spinner on the confirm button while deleting.

## Events

### `confirm`

The user confirmed the delete.
