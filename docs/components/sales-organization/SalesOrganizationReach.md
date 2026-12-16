# `SalesOrganizationReach`

`SalesOrganizationReach` is the **Can act for ({n})** card on the sales organisation's **Companies** tab, under [`SalesOrganizationGrants`](/components/sales-organization/SalesOrganizationGrants.md). It lists every active company the organisation's own grants reach, as last saved, and how. It's read-only: grants change in the card above, and a rep's own companies are on the rep's page.

## Features

- **Server paging** — `POST /wholesale/sales-organizations/{id}/accounts/query` through [`useListQuery`](/composables/useListQuery.md) and [`TableView`](/components/table/TableView.md) in server mode. The wholesale `PagedResult` is mapped with `pagedToBatchResult` (`#shared/utils/sales-district`). The API sorts by name, so the columns don't sort.
- **Search** — the table's search box is sent to the API as `search`. No matches: "No companies match the filter."
- **Columns** — Company (links to the company), Customer number (`externalId`), District, Country, and Access: "Direct", "District" or "Direct and district" (`salesOrganizationAccessKey`).
- **Empty by reason** — before the list is read, `salesOrganizationReachEmptyReason` picks a reason from the saved organisation: deactivated ("its sales reps can't act for any company") first, then no grants ("Give the organisation districts or companies."). With grants that reach nothing active, the table's own empty state says so.
- **Unsaved note** — an info note while the grants card has unsaved changes: the list is as the organisation was last saved.

The page owns the reload: it passes `fetchKey` and calls `refreshNuxtData(fetchKey)` after every save, with the counts that give `total`.

## Usage

```vue
<SalesOrganizationReach
  :organization-id="entityId"
  :organization-name="organization.name"
  :total="reachCount"
  :active="organization.active !== false"
  :grant-count="savedGrantCount"
  :unsaved-grants="grants.hasChanges.value"
  :fetch-key="reachFetchKey"
/>
```

## Props

| Prop               | Type             | Default | Notes                                                        |
| ------------------ | ---------------- | ------- | ------------------------------------------------------------ |
| `organizationId`   | `string`         | —       |                                                              |
| `organizationName` | `string`         | —       | In the description and the inactive reason.                  |
| `total`            | `number \| null` | —       | Saved reach count for the title; `null` drops the count.     |
| `active`           | `boolean`        | —       | Saved, not the form's value.                                 |
| `grantCount`       | `number`         | —       | Saved districts + companies.                                 |
| `unsavedGrants`    | `boolean`        | —       | Shows the unsaved note.                                      |
| `fetchKey`         | `string`         | —       | `useAsyncData` key for the list, so the page can refresh it. |
