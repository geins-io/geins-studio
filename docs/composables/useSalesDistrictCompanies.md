# `useSalesDistrictCompanies`

The companies placed in a sales district, as picked on the district page (`/customers/districts/[id]`), and the part of its Save that places and removes them. Like [`useSalesOrganizationGrants`](/composables/useSalesOrganizationGrants.md), nothing reaches the API until the page saves.

## Features

- `picked` holds the company ids on screen. Replace it to change them; [`DistrictCompanies`](/components/district/DistrictCompanies.md) binds it with `v-model`.
- `changes` is what Save adds and removes (`diffDistrictCompanies` in `#shared/utils/sales-district`); a read-only placement is never removed. `hasChanges` is true while there is something to save: pass it to `useEntityEdit` as `externalChanges`, so the unsaved-changes dialog covers the companies.
- `load()` reads the placed companies (`fetchPlacedCompanies`) and keeps unsaved picks. `loading` and `error` are about the first read only: a later one that fails leaves the rows on screen.
- `save()` makes one `PUT` / `DELETE …/sales-districts/{id}/accounts/{accountId}` per company through [`useBulkRunner`](/composables/useBulkRunner.md), five at a time, then reads the companies again. The runner toasts the outcome, success included, so turn `useEntityEdit`'s own toast off with `updateToast` while there are changes.
  - A company that **fails** stays picked (or removed), so the next Save retries it.
  - A `422` is a read-only placement, here or in the district the company would leave. It's reported as skipped and dropped from the picks.
  - What went through counts as saved even when the read afterwards fails.

## Usage

```ts
const companies = useSalesDistrictCompanies({
  districtId: () => entityId.value,
});

useEntityEdit({
  // …
  externalChanges: companies.hasChanges,
  updateToast: () => !companies.hasChanges.value,
});

onMounted(() => companies.load());

// Save: the district's name, then its companies.
if (renamed) await updateEntity();
if (companies.hasChanges.value) await companies.save();
```

## Type definitions

```ts
function useSalesDistrictCompanies(options: {
  districtId: () => string;
}): UseSalesDistrictCompaniesReturnType;

interface UseSalesDistrictCompaniesReturnType {
  placed: Readonly<Ref<SalesDistrictPlacedAccount[]>>;
  savedIds: Readonly<Ref<string[]>>;
  picked: Ref<string[]>;
  changes: ComputedRef<DistrictCompanyDiff>;
  hasChanges: ComputedRef<boolean>;
  loading: Readonly<Ref<boolean>>;
  error: Readonly<Ref<boolean>>;
  load: () => Promise<void>;
  save: () => Promise<void>;
}
```
