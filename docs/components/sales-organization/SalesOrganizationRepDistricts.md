# `SalesOrganizationRepDistricts`

`SalesOrganizationRepDistricts` is the **Districts** card on the rep page ([`SalesOrganizationRepEdit`](/components/sales-organization/SalesOrganizationRepEdit.md)): the rep's **own** districts, on top of the organisation's, picked in a [`TableView`](/components/table/TableView.md) (Simple mode) with row selection, like the **Can act for** card under it. Columns: **District**, **Companies** (the list's `accountCount`, active and inactive) and **Granted to** ("Sales rep", "Organisation" or "Rep and organisation"; "–" while nobody has it), which follows the ticks.

- The organisation's districts show ticked and locked: they're changed on its Companies tab, not here.
- A read-only rep grant (from an integration) shows ticked and locked, with a lock and "Maintained in {source}" ([`columnLocks`](/composables/useColumns.md#columnlocks), `formatSalesSource`). The draft keeps it, and every replace-all `PUT` sends it back (`salesRepGrantList`), or the API answers 422.
- Both are [locked rows](/components/table/TableView.md#locked-rows) (`canSelectRow`): the header checkbox selects or clears only the free rows. The table's `selection` emit is mapped back onto the draft (`applyPickedIds`), so ids the rep can't pick here stay as they are and the draft keeps its order. Every district shows on one page, so select all reaches them all. The footer counts only the districts the rep can pick.
- With no districts: "There are no districts yet." The description adds "Districts from {organisation} are set on its Companies tab." once the organisation has any.

The rows come from `salesRepDistrictRows` (`app/utils/sales-rep.ts`). The districts come from the page's [`useSalesRepGrantOptions`](/composables/useSalesRepGrantOptions.md) (`grantOptions`), loaded once for every rep: the table skeletons while they load, and a failure shows the table's error state with **Retry**. It edits the draft's `districtIds` (`v-model`); the organisation's Save sends them ([`useSalesOrganizationReps`](/composables/useSalesOrganizationReps.md)).

## Usage

```vue
<SalesOrganizationRepDistricts
  v-model="districtIds"
  :organization-name="organizationName"
  :organization-grants="organization?.districts"
  :saved-grants="saved?.districts"
  :grant-options="grantOptions"
/>
```

## Props

| Prop                 | Type                                | Default     | Notes                                                    |
| -------------------- | ----------------------------------- | ----------- | -------------------------------------------------------- |
| `modelValue`         | `string[]` (`v-model`)              | —           | Required. The rep's own district ids, read-only ones in. |
| `organizationName`   | `string`                            | —           | For the description.                                     |
| `organizationGrants` | `SalesGrant[]`                      | `undefined` | The organisation's saved districts.                      |
| `savedGrants`        | `SalesGrant[]`                      | `undefined` | The rep's saved districts: which ones are read-only.     |
| `grantOptions`       | `UseSalesRepGrantOptionsReturnType` | —           | Required. The page's district list, shared by every rep. |
