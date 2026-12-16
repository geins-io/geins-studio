# `useSalesRepGrantOptions`

The company and district lists the rep page's grant cards pick from ([`SalesOrganizationRepDistricts`](/components/sales-organization/SalesOrganizationRepDistricts.md), [`SalesOrganizationRepCompanies`](/components/sales-organization/SalesOrganizationRepCompanies.md)), loaded once per sales organisation page. Every rep opened on the page stays mounted, so without it each one would read every company and district again.

## Features

- `ensureLoaded()` loads both lists the first time it's called (the first rep's cards call it in setup) and does nothing after that
- `companies` is a [`useCompanyOptions`](/composables/useCompanyOptions.md): every company, with its district and, for a company that is a sales organisation, the organisation's name
- `districts` is every district with its company count (`useSalesDistricts().fetchDistricts()`, no error toast)
- A failure shows on the card with **Retry**: `companies.load()` or `loadDistricts()` reads that list again

## Usage

```ts
// [id].vue: one per page, handed to every rep
const salesRepGrantOptions = useSalesRepGrantOptions();
```

```vue
<SalesOrganizationRepEdit :grant-options="salesRepGrantOptions" />
```

## Type definitions

```ts
interface UseSalesRepGrantOptionsReturnType {
  companies: UseCompanyOptionsReturnType;
  districts: Readonly<Ref<SalesDistrictSummary[]>>;
  districtsLoading: Readonly<Ref<boolean>>;
  districtsError: Readonly<Ref<boolean>>;
  loadDistricts: () => Promise<void>;
  ensureLoaded: () => void;
}
```
