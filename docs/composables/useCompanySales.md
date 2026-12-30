# `useCompanySales`

Who sells to a company, for the company page: the districts for its **District** select, every active rep for its **Sales reps** field, the sales coverage behind "Through district", and the sales organisation the company is, for its **Sells for us** card. See [Customers → Sales representatives](/domains/customers.md#key-concepts).

## Features

- `load()` — districts (`GET /wholesale/sales-districts`), every active rep (`customerApi.salesRep.queryAll`) and the company's coverage (`GET /wholesale/account/{id}/sales-coverage`) at once; a failed read is logged and keeps its last value
- `loadDistricts()` — districts only, for the create form (reps and coverage need the company id)
- `loadSalesOrganization(id)` — the organisation the company is (`salesOrganization.get`) and its rep count (`salesOrganizationRepCount`, `null` when the count failed), for [`CompanySalesOrganizationCard`](/components/company/CompanySalesOrganizationCard); no id clears both. Separate from `load()`, so re-reading the grants after a failed save leaves it alone
- `companySalesReps` — `splitCompanySalesReps`: `direct` (reps whose own `accounts` hold the company), `locked` (those grants that are `readOnly`) and `throughDistrict` (coverage reps that reach it through its district instead)
- `salesRepOptions` — picker options, each rep labelled `Name – Organisation`
- `saveSalesReps(from, to)` — `PUT`s the added reps' grants and `DELETE`s the removed ones; `false` when any call failed (each failure raises the global error toast). Both calls are idempotent, so saving again after a partial failure is safe. Some calls may have gone through, so the caller re-runs `load()` after a failure: the page diffs the field against `companySalesReps.direct`, and tracks its unsaved changes against it too (`excludeSaveFields: ['salesReps']` + `externalChanges`), not against the load-time snapshot

## Usage

```ts
const {
  districts,
  salesRepOptions,
  companySalesReps,
  load,
  loadSalesOrganization,
  saveSalesReps,
} = useCompanySales(() => entityId.value);

// parseEntityData — fill the form first, and don't await these: a slow read
// would leave every field empty. The reps field is disabled until load() is done.
void loadSalesOrganization(company.salesOrganizationId);
void load().then(() =>
  form.setFieldValue('details.salesReps', companySalesReps.value.direct),
);

// Save — grants first, then the company (its reload calls load() again)
const saved = await saveSalesReps(
  companySalesReps.value.direct,
  form.values.details.salesReps,
);
if (saved) await updateEntity(undefined, { fields: ['all'] });
```

## Type definitions

```ts
function useCompanySales(
  companyId: MaybeRefOrGetter<string>,
): UseCompanySalesReturnType;

interface UseCompanySalesReturnType {
  districts: Ref<SalesDistrict[]>;
  salesReps: Ref<SalesRep[]>;
  coverage: Ref<SalesCoverage | null>;
  salesOrganization: Ref<SalesOrganization | null>;
  salesOrganizationRepCount: Ref<number | null>;
  salesRepOptions: ComputedRef<EntityBaseWithName[]>;
  companySalesReps: ComputedRef<CompanySalesReps>;
  load: () => Promise<void>;
  loadDistricts: () => Promise<void>;
  loadSalesOrganization: (id?: string) => Promise<void>;
  saveSalesReps: (from: string[], to: string[]) => Promise<boolean>;
}
```
