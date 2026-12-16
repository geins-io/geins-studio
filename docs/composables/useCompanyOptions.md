# `useCompanyOptions`

Loads the companies for a picker that places or grants them: the district panel's quick add today, the sales organisation's and the sales rep's grants next. Pair it with [`CompanyQuickAdd`](/components/company/CompanyQuickAdd.md).

## Features

- `load(filter?)` reads **every page** of `POST /wholesale/account/query` (1000 at a time, `fetchAllPages` from `#shared/utils/sales-district`) and replaces `options`
- Each row keeps its district (`salesDistrictId`, `salesDistrictName`); a company that **is** a sales organisation (`salesOrganizationId`) gets the organisation's name as `salesOrganizationName`, from `customerApi.salesOrganization.list()` (a few rows, read alongside)
- If the organisations fail to load, the companies still do: the picker marks them with the generic "Sales organisation" instead of a name
- `filter` is the API's own: `search` (name or customer number) and `inNoSalesDistrict` (only companies in no district). A picker that already holds every company narrows them client-side with `filterCompanyOptions(options, filter)` (`#shared/utils/company-options`) — same filter, no reload
- Opts out of the global error toast (the query is a POST): `error` turns on instead, for an inline error with Retry
- Drops the answer of a load that a newer `load()` or `clear()` overtook, so a panel that moves on never shows the last one's companies

## Usage

```ts
const { options: companies, loading, error, load, clear } = useCompanyOptions();

watch(open, (value) => {
  clear();
  if (value) load();
});
```

```vue
<template>
  <CompanyQuickAdd
    v-if="!loading && !error"
    :companies="companies"
    :selection="pickedIds"
    @add="add"
    @remove="remove"
  />
</template>
```

## Type definitions

```ts
interface UseCompanyOptionsReturnType {
  options: Readonly<Ref<CustomerCompanyOption[]>>;
  loading: Readonly<Ref<boolean>>;
  error: Readonly<Ref<boolean>>;
  load: (filter?: CustomerCompanyOptionsFilter) => Promise<void>;
  clear: () => void;
}

interface CustomerCompanyOption extends CustomerCompanySummary {
  /** The name of the sales organisation the company is, when it's known. */
  salesOrganizationName?: string;
}

type CustomerCompanyOptionsFilter = Pick<
  CustomerCompanyQuery,
  'search' | 'inNoSalesDistrict'
>;
```

## Pure helpers

In `#shared/utils/company-options`:

- `companyOptionsFrom(companies, organizations)` — names each sales organisation
- `matchesCompanySearch(company, term)` — name or customer number, case-insensitive; a blank term matches all
- `filterCompanyOptions(options, filter)` — the API filter on loaded rows
- `companyOptionMeta(company, noDistrict)` — "{customer number} · {district}", the district falling back to its id, then to `noDistrict`
- `companyOptionMarking(company, fallback)` — the organisation's name, `fallback` when unknown, `undefined` for any other company

## Related

- [`CompanyQuickAdd`](/components/company/CompanyQuickAdd.md)
- [`DistrictPanel`](/components/district/DistrictPanel.md) — loads the district quick add's companies with it
- [Customers → Company picker](/domains/customers#key-concepts)
