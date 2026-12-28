# `SalesOrganizationRepCompanies`

`SalesOrganizationRepCompanies` is the **Companies** card on the rep page ([`SalesOrganizationRepEdit`](/components/sales-organization/SalesOrganizationRepEdit.md)): companies the rep can act for whatever district they're in, on top of the organisation's.

- Beside the title, a quick add over every company ([`CompanyQuickAdd`](/components/company/CompanyQuickAdd.md), from the page's [`useSalesRepGrantOptions`](/composables/useSalesRepGrantOptions.md) (`grantOptions`), loaded once for every rep). The organisation's companies are left out of it: the rep has them already.
- Below it, a [`TableView`](/components/table/TableView.md) (Simple mode), like the **Can act for** card: the organisation's companies first, with a disabled ×; then the rep's own, each with × ([`TableCellDelete`](/components/table/cell/TableCellDelete.md), "Remove {name}"). Columns: **Company** (the name, or the id if it's gone from the register), **District** (the company's district, "No district" when none) and **Granted to** ("Sales rep", "Organisation" or "Rep and organisation", the draft included). Every company shows on one page. The table skeletons while the companies load.
- A read-only rep grant shows a lock with "Maintained in {source}" ([`columnLocks`](/composables/useColumns.md#columnlocks)) and a disabled ×, and picking it again in the quick add does nothing. The draft keeps it, and every replace-all `PUT` sends it back.
- The description adds "Companies from {organisation} are set on its Companies tab." once the organisation has any.

The rows come from `salesRepCompanyRows` (`app/utils/sales-rep.ts`). Without rows it shows its empty state, which points to the quick add. A failed company load shows the table's error state with **Retry**, without the quick add. The card edits the draft's `accountIds` (`v-model`); the organisation's Save sends them ([`useSalesOrganizationReps`](/composables/useSalesOrganizationReps.md)).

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
