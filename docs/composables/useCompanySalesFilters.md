# `useCompanySalesFilters`

The companies list's **Sales rep** and **Sales organisation** filters: their options, and which companies a picked rep or organisation reaches. See [Customers → Companies list ↔ sales network](/domains/customers.md#key-concepts).

## Features

- `loadSalesRepOptions()` — every rep (`customerApi.salesRep.queryAll`), labelled `Name – Organisation` (`salesRepFilterOptions`), as async filter-kit options. Read once and shared with `load`'s id check; a failed read is tried again on the next call
- `loadSalesOrganizationOptions()` — every organisation (`customerApi.salesOrganization.list`), by name, read the same way
- `load(kind, id)` — loads the companies a rep (`salesRep.id(id).accounts.queryAll()`, every page) or an organisation reaches, unless cached. It first checks the id against the options: one that's no rep or organisation (a stale link) answers `false` quietly, with no call and no toast; if the options can't be read, it loads anyway. `false` too when a call failed. An organisation reaches what its **active** reps reach (`unionAccountIds`), 4 rep queries at a time, reusing each rep's cached set, and stops at the first failed one; its own accounts query would leave out the reps' own grants. The reads suppress their own error toasts, so a failed load raises **one** global error toast (`showGlobalErrorToast`), not one per rep. Calls for a pick that's already loading share that load, and its toast
- `accountIds(kind, id)` — the loaded set, reactive; `undefined` until loaded
- `reset()` — forgets every set, for when placements or grants may have changed; a load already running when it's called doesn't store what it read

## Usage

```ts
const salesFilters = useCompanySalesFilters();

// Filter definition
{ name: 'salesRep', label: 'sales_rep', kind: 'multiselect',
  options: salesFilters.loadSalesRepOptions }

// matchesListFilters accessor: the picked reps that reach the row
salesRep: (row) =>
  reachingSalesFilterValues(row._id, filters.value.salesRep, (id) =>
    salesFilters.accountIds('salesRep', id),
  ),

// When a pick is added: load it, and drop it if that failed
const loaded = await salesFilters.load('salesRep', id);
if (!loaded && filters.value.salesRep?.includes(id))
  listFilters.toggleValue('salesRep', id);
```

While a pick's set is `undefined` it matches no row, so the page shows its loading state until every pick is in.

## Type definitions

```ts
type CompanySalesFilterKind = 'salesRep' | 'salesOrganization';

function useCompanySalesFilters(): UseCompanySalesFiltersReturnType;

interface UseCompanySalesFiltersReturnType {
  loadSalesRepOptions: () => Promise<ListFilterOption[]>;
  loadSalesOrganizationOptions: () => Promise<ListFilterOption[]>;
  accountIds: (
    kind: CompanySalesFilterKind,
    id: string,
  ) => ReadonlySet<string> | undefined;
  load: (kind: CompanySalesFilterKind, id: string) => Promise<boolean>;
  reset: () => void;
}
```
