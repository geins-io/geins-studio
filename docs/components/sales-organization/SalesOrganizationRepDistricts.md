# `SalesOrganizationRepDistricts`

`SalesOrganizationRepDistricts` is the **Districts** card on the rep page ([`SalesOrganizationRepEdit`](/components/sales-organization/SalesOrganizationRepEdit.md)): the rep's **own** districts, on top of the organisation's. Every district is a checkbox row with its company count ("{n} companies", the list's `accountCount`, active and inactive).

- The organisation's districts show checked and disabled, with a "From the organisation" badge: they're changed on its Companies tab, not here.
- A read-only rep grant (from an integration) shows checked and disabled, with a lock and "Maintained in {source}" (`formatSalesSource`). The draft keeps it, and every replace-all `PUT` sends it back (`salesRepGrantList`), or the API answers 422.
- With no districts: "There are no districts yet." The description adds "Districts from {organisation} are set on its Companies tab." once the organisation has any.

The rows come from `salesRepDistrictRows` (`app/utils/sales-rep.ts`). The districts come from the page's [`useSalesRepGrantOptions`](/composables/useSalesRepGrantOptions.md) (`grantOptions`), loaded once for every rep; a failure shows inline with **Retry**. It edits the draft's `districtIds` (`v-model`); the organisation's Save sends them ([`useSalesOrganizationReps`](/composables/useSalesOrganizationReps.md)).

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
