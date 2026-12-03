# `useSalesDistricts`

Reads for the districts page and [`DistrictPanel`](/components/district/DistrictPanel.md).

## Features

- `fetchDistricts()` — every district as a list row (`SalesDistrictSummary`, with `accountCount`) from `POST /wholesale/sales-districts/query`, paging until the last page
- `fetchHolders(id)` — who holds a district: the sales organisations granted it (all organisations, filtered on their `districts` grants — the API has no filter) and the reps holding it directly (`POST /wholesale/sales-reps/query` with `salesDistrictIds`)
- Both opt out of the global error toast (the query endpoints are POSTs); callers show failures inline

## Usage

```ts
const { fetchDistricts, fetchHolders } = useSalesDistricts();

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
}
```
