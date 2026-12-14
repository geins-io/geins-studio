# `useSalesDistricts`

Reads for the districts page and [`DistrictPanel`](/components/district/DistrictPanel.md).

## Features

- `fetchDistricts()` — every district as a list row (`SalesDistrictSummary`, with `accountCount`) from `POST /wholesale/sales-districts/query`, paging until the last page
- `fetchHolders(id)` — who holds a district: the sales organisations granted it (all organisations, filtered on their `districts` grants — the API has no filter) and the reps holding it directly (`POST /wholesale/sales-reps/query` with `salesDistrictIds`)
- `fetchPlacedCompanies(id)` — the district's companies, with `readOnly` and `source` per placement (`POST /wholesale/sales-districts/{id}/accounts/query`)
- `fetchCompanies()` — every company with its current district (`POST /wholesale/account/query`), for the panel's company picker
- `fetchDistricts`, `fetchPlacedCompanies` and `fetchCompanies` page through 1000 at a time (`fetchAllPages` from `#shared/utils/sales-district`); `fetchHolders` reads one page of up to 1000 reps. All opt out of the global error toast (the query endpoints are POSTs); callers show failures inline

## Usage

```ts
const { fetchDistricts, fetchHolders, fetchPlacedCompanies, fetchCompanies } =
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
  fetchCompanies: () => Promise<CustomerCompanySummary[]>;
}
```
