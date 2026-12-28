# `useSalesOrganizationGrants`

The sales organisation's own grants — the districts and single companies every rep in it can act for — as picked on its **Companies** tab, and the part of the organisation's Save that writes them. Like [`useSalesOrganizationReps`](/composables/useSalesOrganizationReps.md), nothing reaches the API until the page saves.

## Features

- `draft` holds the grants on screen (`SalesOrganizationGrantIds`: `districtIds`, `accountIds`). Replace it to change them; [`SalesOrganizationGrants`](/components/sales-organization/SalesOrganizationGrants.md) binds it with `v-model:grants`.
- `sync(organization)` takes the saved grants from an organisation response (`districts[]` and `accounts[]` are `SalesGrant`s; only their ids count). A draft without changes follows them; a changed draft is kept, so the re-read that `useEntityEdit`'s update does between the organisation `PATCH` and the grant calls doesn't lose it. Call it from `parseEntityData`.
- `hasChanges` is true while a list differs from the saved one, order ignored (`salesOrganizationGrantSavePlan`). Pass it to `useEntityEdit` as `externalChanges`, so the unsaved-changes indicator and the route guard cover grants.
- `added` is what the draft adds to the saved grants (`addedSalesOrganizationGrants`), for the internal-team confirm.
- `save()` sends one replace-all `PUT` per changed list — `customerApi.salesOrganization.id(id).grants.replaceDistricts(ids)` (`PUT …/districts`) and `.replaceAccounts(ids)` (`PUT …/accounts`). A failed call keeps its change. Resolves to what failed (`SalesOrganizationGrantSaveFailure[]`: `part`, `district` or `company`, and the `error`), empty when every call went through. The calls suppress the global API error toast: the page says what wasn't saved, together with any reps, in one toast. The routes don't answer the organisation, so the page reads it again afterwards.

On an organisation, grants are never `readOnly`, so nothing is locked or kept back here. Grant logic lives in `app/utils/sales-organization-grants.ts`.

## Usage

```ts
const grants = useSalesOrganizationGrants({
  salesOrganizationId: () => entityId.value,
});

useEntityEdit({
  // …
  externalChanges: computed(
    () => salesReps.hasChanges.value || grants.hasChanges.value,
  ),
  parseEntityData: (entity) => {
    grants.sync(entity);
    // …
  },
});

// Save: the organisation, then the grants, then the reps.
await updateEntity();
if (grants.hasChanges.value) {
  const failures = await grants.save();
  await parseAndSaveData(await customerApi.salesOrganization.get(id));
}
```

## Type definitions

```ts
function useSalesOrganizationGrants(options: {
  salesOrganizationId: () => string;
}): UseSalesOrganizationGrantsReturnType;

interface UseSalesOrganizationGrantsReturnType {
  draft: Ref<SalesOrganizationGrantIds>;
  hasChanges: ComputedRef<boolean>;
  added: ComputedRef<SalesOrganizationGrantIds>;
  sync: (
    organization: Pick<SalesOrganization, 'districts' | 'accounts'>,
  ) => void;
  save: () => Promise<SalesOrganizationGrantSaveFailure[]>;
}
```
