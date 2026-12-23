# `useSalesDistricts`

Reads for the districts list and the district page. The page's companies go through [`useSalesDistrictCompanies`](/composables/useSalesDistrictCompanies.md), which reads them here.

## Features

- `fetchDistricts()` — every district as a list row (`SalesDistrictSummary`, with `accountCount`) from `POST /wholesale/sales-districts/query`, paging until the last page
- `fetchHolders(id)` — who holds a district: the sales organisations granted it (all organisations, filtered on their `districts` grants — the API has no filter) and the reps holding it directly (`POST /wholesale/sales-reps/query` with `salesDistrictIds`). `districtHolderRows` (`#shared/utils/sales-district`) turns them into the rows of the page's Held by table, each with its link
- `fetchPlacedCompanies(id)` — the district's companies, with `readOnly` and `source` per placement (`POST /wholesale/sales-districts/{id}/accounts/query`)
- The page's company picker loads its companies with [`useCompanyOptions`](/composables/useCompanyOptions.md)
- `fetchDistricts` and `fetchPlacedCompanies` page through 1000 at a time (`fetchAllPages` from `#shared/utils/sales-district`); `fetchHolders` reads one page of up to 1000 reps. All opt out of the global error toast (the query endpoints are POSTs); callers show failures inline

## Usage

```ts
const { fetchDistricts, fetchHolders, fetchPlacedCompanies } =
  useSalesDistricts();

const { data, error, refresh } = await useAsyncData(
  'customer-districts-list',
  () => fetchDistricts(),
);

const holders = await fetchHolders(district._id);
// holders.organizations, holders.reps
```

## Type definitions

```ts
interface UseSalesDistrictsReturnType {
  fetchDistricts: () => Promise<SalesDistrictSummary[]>;
  fetchHolders: (districtId: string) => Promise<SalesDistrictHolders>;
  fetchPlacedCompanies: (
    districtId: string,
  ) => Promise<SalesDistrictPlacedAccount[]>;
}
```
