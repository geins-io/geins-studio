# `SalesOrganizationRepReach`

`SalesOrganizationRepReach` is the **Can act for ({n})** card on the rep page ([`SalesOrganizationRepEdit`](/components/sales-organization/SalesOrganizationRepEdit.md)), below the rep's own [Districts](/components/sales-organization/SalesOrganizationRepDistricts.md) and [Companies](/components/sales-organization/SalesOrganizationRepCompanies.md). It's read-only: every active company the rep can act for, how it's reached and who holds the grant, from `POST /wholesale/sales-reps/{id}/accounts/query` (`customerApi.salesRep.id(id).accounts.query()`).

- Columns: **Company** (links to the company), **District**, **Access** ("Direct", "District" or "Direct and district") and **Granted to** ("Sales rep", "Organisation" or "Rep and organisation"). The labels come from `salesOrganizationAccessKey` (`app/utils/sales-organization-grants.ts`, shared with the organisation's own [Can act for](/components/sales-organization/SalesOrganizationReach.md)) and `salesGrantedToLabelKey` (`app/utils/sales-rep.ts`); a value the API adds later shows raw.
- Paged and searched on the server ([`useListQuery`](/composables/useListQuery.md) in a server-mode [`TableView`](/components/table/TableView.md)); search matches the name or customer number. The wholesale page becomes the batch result `useListQuery` reads with `pagedToBatchResult` (`shared/utils/sales-district.ts`). The title's count is the unsearched total.
- It shows the rep **as last saved**, not the draft: the API computes it, and recomputing every company on each edit isn't worth it. While the page has unsaved changes an info note says so. It reloads when a Save changed the rep or the organisation's active state or grants (their saved data differs, not just a new object from the reload).
- Empty, it says why (`salesRepReachEmptyReason`): the rep isn't saved yet, the rep is inactive, the organisation is deactivated (the API answers an empty page for either), or neither holds a district or company.
- A failed load shows the table's error state with **Retry**. The read sends no error toast.

## Usage

```vue
<SalesOrganizationRepReach
  :saved="saved"
  :organization="organization"
  :unsaved-changes="unsavedChanges"
/>
```

## Props

| Prop             | Type                | Default     | Notes                                                      |
| ---------------- | ------------------- | ----------- | ---------------------------------------------------------- |
| `saved`          | `SalesRep`          | `undefined` | The saved rep; none for a new one (no list yet).           |
| `organization`   | `SalesOrganization` | `undefined` | The saved organisation: its name and whether it's active.  |
| `unsavedChanges` | `boolean`           | `false`     | The page has unsaved changes: shows the "last saved" note. |
