# `DistrictPanel`

`DistrictPanel` is the slide-in [`PanelEdit`](/components/panel/PanelEdit) for adding, renaming and deleting a sales district from the districts list (`/customers/districts`). Districts have no page of their own.

## Features

- **Add or edit** — no `district` prop adds one ("Add district"); a district renames it and picks its companies. Save is disabled until the name or the companies change.
- **Read-only districts** (`readOnly`, imported from e.g. Monitor) open with the name and companies disabled, an info notice naming the source, and only a Close button — the API refuses rename, delete and placements.
- **Companies** — on open it loads the district's placements and, apart from them so the saved list never waits on the bigger load, every company for the quick add (skipped for a read-only district) — [`useSalesDistricts`](/composables/useSalesDistricts.md) `fetchPlacedCompanies` and [`useCompanyOptions`](/composables/useCompanyOptions.md). [`DistrictCompanies`](./DistrictCompanies.md) edits the picked ids; it's `inert` while saving. Save renames only if the name changed, then diffs picked against placed (`diffDistrictCompanies`, never removing a read-only placement) and saves one call per company — `PUT` / `DELETE /wholesale/sales-districts/{id}/accounts/{accountId}`, five at a time through [`useBulkRunner`](/composables/useBulkRunner.md)'s per-item mode, which owns the outcome toast. No route takes a diff, and the replace-all `PUT` fails as a whole.
- **Partial save** — a `422` (read-only placement) counts as skipped. If any company failed or was skipped, the panel stays open: the runner's summary toast ("3 of 5 companies updated", or "Something went wrong while updating district" when nothing went through; the skipped note, the first error, how many are still unsaved), the list refetches, the placements and the quick add's companies reload, and the failed changes stay picked (`pickedAfterPartialSave`) so Save retries them.
- **Held by** — the sales organisations granted the district and the reps holding it directly ([`useSalesDistricts`](/composables/useSalesDistricts.md) `fetchHolders`). Read-only: both are changed on the organisation or rep.
- **Changelog** — the district's own history from `changelogApi.getForEntity('salesdistrict', id)` (`GET /changelog/salesdistrict/{id}`), shown with [`ContentChangelog`](/components/content/ContentChangelog) and a retry on error. It loads on every open, read-only districts included. A full save closes the panel, so the next open reads it fresh; after a partial save it refetches only when the rename or a company went through.
- **Delete** — runs [`useSalesDistrictDelete`](/composables/useSalesDistrictDelete.md) with the holders it already has, then [`DistrictDeleteDialog`](./DistrictDeleteDialog.md). The panel's button is not red; only the confirm is.
- Reseeds its form on every open with `resetForm({ values }, { force: true })` and tracks unsaved changes with [`usePanelDirty`](/composables/usePanelDirty.md) for the name, plus a non-empty company diff.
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

Panel visibility. Closing with an edited name or picked companies goes through the unsaved-changes dialog.

## Events

### `saved`

Emitted after a district is added or saved, also after a partial save — refetch the list.

### `deleted`

Emitted after the district is deleted; the panel closes itself.
