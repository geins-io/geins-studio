# `DistrictPanel`

`DistrictPanel` is the slide-in [`PanelEdit`](/components/panel/PanelEdit) for adding, renaming and deleting a sales district from the districts list (`/customers/districts`). Districts have no page of their own.

## Features

- **Add or edit** — no `district` prop adds one ("Add district"); a district renames it. Save is disabled until the name changes.
- **Read-only districts** (`readOnly`, imported from e.g. Monitor) open with the name disabled, an info notice naming the source, and only a Close button — the API refuses rename and delete.
- **Companies** — [`DistrictCompanies`](./DistrictCompanies.md): the companies placed in the district, searchable and paged, each linking to its company page.
- **Held by** — the sales organisations granted the district and the reps holding it directly ([`useSalesDistricts`](/composables/useSalesDistricts.md) `fetchHolders`). Read-only: both are changed on the organisation or rep.
- **Delete** — runs [`useSalesDistrictDelete`](/composables/useSalesDistrictDelete.md) with the holders it already has, then [`DistrictDeleteDialog`](./DistrictDeleteDialog.md). The panel's button is not red; only the confirm is.
- Reseeds its form on every open with `resetForm({ values }, { force: true })` and tracks unsaved changes with [`usePanelDirty`](/composables/usePanelDirty.md).
- Owns its success toasts (`entity_created` / `entity_updated` / `entity_deleted`); API errors go to the global error toast.

## Usage

```vue
<script setup lang="ts">
const panelOpen = ref(false);
const panelDistrict = ref<SalesDistrictSummary>();

function openPanel(district?: SalesDistrictSummary) {
  panelDistrict.value = district;
  panelOpen.value = true;
}
</script>

<template>
  <DistrictPanel
    v-model:open="panelOpen"
    :district="panelDistrict"
    @saved="refresh()"
    @deleted="refresh()"
  />
</template>
```

## Props

### `district`

```ts
district?: SalesDistrictSummary;
```

The district to edit, as a list row (it needs `accountCount`). Leave it out to add a district.

## v-model

### `open`

```ts
open: boolean;
```

Panel visibility. Closing while the name is edited goes through the unsaved-changes dialog.

## Events

### `saved`

Emitted after a district is added or renamed — refetch the list.

### `deleted`

Emitted after the district is deleted; the panel closes itself.
