# `SalesOrganizationRepCompanies`

`SalesOrganizationRepCompanies` is the **Companies** card on the rep page ([`SalesOrganizationRepEdit`](/components/sales-organization/SalesOrganizationRepEdit.md)): companies the rep can act for whatever district they're in, on top of the organisation's.

- A quick add over every company ([`CompanyQuickAdd`](/components/company/CompanyQuickAdd.md), from the page's [`useSalesRepGrantOptions`](/composables/useSalesRepGrantOptions.md) (`grantOptions`), loaded once for every rep). The organisation's companies are left out of it: the rep has them already.
- Below it, the organisation's companies first, with a "From the organisation" badge and no remove; then the rep's own, each with × ("Remove {name}"). Each row reads "{name}" and "{customer number} · {district}", or the id until the companies load.
- A read-only rep grant shows a lock and "Maintained in {source}" instead of ×, and picking it again in the quick add does nothing. The draft keeps it, and every replace-all `PUT` sends it back.
- The description adds "Companies from {organisation} are set on its Companies tab." once the organisation has any.

The rows come from `salesRepCompanyRows` (`app/utils/sales-rep.ts`). A failed company load shows inline with **Retry**. The card edits the draft's `accountIds` (`v-model`); the organisation's Save sends them ([`useSalesOrganizationReps`](/composables/useSalesOrganizationReps.md)).

## Usage

```vue
<SalesOrganizationRepCompanies
  v-model="accountIds"
  :organization-name="organizationName"
  :organization-grants="organization?.accounts"
  :saved-grants="saved?.accounts"
  :grant-options="grantOptions"
/>
```

## Props

| Prop                 | Type                                | Default     | Notes                                                   |
| -------------------- | ----------------------------------- | ----------- | ------------------------------------------------------- |
| `modelValue`         | `string[]` (`v-model`)              | —           | Required. The rep's own company ids, read-only ones in. |
| `organizationName`   | `string`                            | —           | For the description.                                    |
| `organizationGrants` | `SalesGrant[]`                      | `undefined` | The organisation's saved companies.                     |
| `savedGrants`        | `SalesGrant[]`                      | `undefined` | The rep's saved companies: which ones are read-only.    |
| `grantOptions`       | `UseSalesRepGrantOptionsReturnType` | —           | Required. The page's company list, shared by every rep. |
