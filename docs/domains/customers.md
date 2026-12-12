# Customers Domain

> Company (wholesale account) management: companies, buyers, sales reps, addresses, and price list assignments.
> For system architecture, see `ARCHITECTURE.md`. For app-level routing, see `APP.md`.

---

## Purpose

The Customers domain manages B2B wholesale accounts. A company is the central entity, with buyers (contact persons who place orders), sales representatives, billing/shipping addresses, and assigned price lists.

## Key Concepts

**Company ↔ Buyer relationship** — Companies have multiple buyers. Buyers are scoped to a company and can be assigned dedicated price lists (`restrictToDedicatedPriceLists`). Buyer CRUD is nested under the company: `/wholesale/account/{companyId}/buyer`.

**Sales representatives** — A rep belongs to one sales organisation (internal team or partner) and reaches a company through its own grants (`accounts`, `districts`) or its organisation's. The company page's **Sales reps** field holds the reps granted the company **directly**: read from each active rep's own `accounts` (`salesRep.query({ active: true })`, all pages), written one rep at a time with `salesRep.id(repId).account.add/remove(companyId)` (`PUT`/`DELETE /wholesale/sales-reps/{id}/accounts/{accountId}`, both idempotent). A `readOnly` (imported) grant is locked in the field — the API answers 422 to its delete. The account's own `salesReps` field (API users with a direct grant only) is deprecated: the company page neither reads nor writes it. Other readers (companies list, quotation owner, dashboard) still do, until their own issues move them.

**Company ↔ district** — The company's `salesDistrictId` (empty = none) places it in a district; the company page's **District** select (also in the create form) sends it on the account update — only when it changed, so an open page can't move a company back; `''` takes it out. A `readOnly` placement (the company's row in its district's `accounts`) locks the select with the source system's name, and a read-only district can't be chosen as a target. Placing needs sales organisation write access (`wso:w`), so create leaves an empty district out.

**Sales coverage** — `customerApi.company.salesCoverage(id)` (`GET /wholesale/account/{id}/sales-coverage`) answers who sells to a company: active organisations and reps, each with `access` (`direct` / `district` / `both`) and, for reps, `grantedTo` (`salesRep` / `organization` / `both`). Coverage merges a rep's grants with its organisation's, so it can't tell a rep's own direct grant apart — the page takes direct reps from the reps' `accounts` and uses coverage only for **Through district** (not direct, `access` district or both). `splitCompanySalesReps` (`shared/utils/company-sales.ts`) does the split; [`useCompanySales`](../composables/useCompanySales.md) loads districts, reps and coverage in `parseEntityData` (districts only in the create form) and saves grants before the company update, like the company's price lists. The field's unsaved changes are measured against the loaded grants (`excludeSaveFields: ['salesReps']` + `externalChanges`), not the snapshot, and a failed save re-reads them: grants that went through stay saved even when the company update fails. The summary's **Sales** section shows District, Sales reps and Through district (the last only while the district is unchanged — it's known for the saved one), plus **Sells for us** when the company is a sales organisation.

**Company that sells for us** — An external sales organisation can be a company too: the account's `salesOrganizationId` names it (the organisation's `accountId` is the other end of the same link). The company page then shows a **Sells for us** card ([`CompanySalesOrganizationCard`](../components/company/CompanySalesOrganizationCard.md)): the organisation's name, type, inactive badge, rep count and direct district/company grants, with a link to it. The link is made and ended on the sales organisation page only.

**Company groups** — Implemented via the `tags` field on the company. The UI converts between tag strings and "company groups" display format using `extractCompanyGroupsFromTags()` / `convertCompanyGroupsToTags()`.

**VAT validation** — `validateVatNumber(vatNumber)` calls the VIES service to validate EU VAT numbers, returning `CustomerVatValidation` with validation status, name, and address.

**Districts** — The merchant's own groups of companies (`/customers/districts`, registry key `district`, API `/wholesale/sales-districts`), shared by the internal sales team and every partner. A company is in at most one district; a sales organisation or rep granted a district can act for every company in it. The list (`customerApi.salesDistrict.query`, all pages, client-side filter) shows name, companies (`accountCount`) and a lock on read-only ones; the name and the row menu's Edit open [`DistrictPanel`](../components/district/DistrictPanel.md) — districts have no page of their own. The panel renames (`PATCH`, name only), picks the companies placed in it ([`DistrictCompanies`](../components/district/DistrictCompanies.md); quick add over every company from `POST /wholesale/account/query`, each showing its current district) and lists, read-only, who holds it: organisations through their `districts` grants (fetched whole and filtered — no API filter) and reps holding it directly (`salesRep.query({ salesDistrictIds })`; a grant through the rep's organisation doesn't count there). Picking warns before Save which companies move from another district and which are left in none. Save diffs picked against placed (`diffDistrictCompanies`; read-only placements are never removed) and saves one `PUT` / `DELETE …/accounts/{accountId}` per company through `useBulkRunner`'s per-item mode — no route takes a diff and the replace-all `PUT` fails as a whole; a partial save keeps the panel open with the failed changes still picked. "Open in companies" opens the companies list filtered on the district. Granting happens on the organisation or rep (Phase 3). Nav item is dev-only until Phase 3.

**Companies list ↔ districts** — The companies list (client-side) loads the districts alongside the companies (`salesDistrict.list()`; a failed load leaves the list working, showing the raw id) and adds a **District** column after Name (the name from the account's `salesDistrictId`, "–" when none), a **District** filter (filter kit, client mode: the districts plus "No district", value `none`) and the bulk action **Set district** ([`CompanyBulkDistrict`](../components/company/CompanyBulkDistrict.md)). The filter syncs with `?district=` (one id, a comma list, or `none`; `districtFilterFromQuery` / `districtFilterToQuery`), so other pages link straight to a filtered list; changing it clears the selection. Set district has no bulk route: it runs one call per company in [`useBulkRunner`](../composables/useBulkRunner.md)'s per-item mode (5 at a time). `districtPlacementCall` picks the call — `PUT /wholesale/sales-districts/{target}/accounts/{id}` places (and moves) a company, `DELETE` on its **current** district clears it, and a company already where it should be gets no call. A `422` means a read-only placement and counts as skipped; the run ends with one toast (updated / skipped / failed), keeps failed companies selected and refreshes the list once. Read-only districts can't be picked.

**District delete rule** — `getDistrictDeleteBlock` (`shared/utils/sales-district.ts`) mirrors the API: refused when the district is `readOnly` (422), has companies placed (409), or a rep holds a read-only grant to it (422). Otherwise deleting takes its grants with it — the confirm names how many organisations and reps lose it. [`useSalesDistrictDelete`](../composables/useSalesDistrictDelete.md) picks the refused or confirm dialog before opening.

**Read-only (`source`) records** — Districts, placements and grants carry `source` (`sonora` for API-made, `monitor` for imported) and `readOnly`. Decide what can change by `readOnly`, never by `source` (more systems may appear); show the source only as a label (`formatSalesSource`).

## Sales network

A merchant sells through **sales organisations** (`/wholesale/sales-organizations`, registry key `sales_organisation`, pages under `customers/sales-organisations`). The UI says "organisation"; the API and the types (`SalesOrganization*` in `shared/types/SalesOrganization.ts`) say "organization".

- **Types.** `internal` is a team of the merchant's own sales staff; `external` is a company that sells on the merchant's behalf. The type is chosen at create and fixed after: the API refuses a change. A merchant can have several internal teams. The **default** one (`isDefault`) is the oldest active internal team; when it's deleted or deactivated, the next oldest takes over. Identify it by `isDefault`, never by `type`.
- **Tags.** Free-text labels the merchant sorts organisations with (agents, distributors, markets — which used to be types). A write replaces the list (`[]` clears). `GET …/tags` lists every tag in use; `POST …/query` filters on `tags` (any of them).
- **Linked company** (`accountId`). Only an external organisation can be a company customer too; linking an internal one answers 422. The company then answers the organisation's id as its `salesOrganizationId`. A company links to one organisation at most: the API refuses a second link, so pickers leave out companies whose `salesOrganizationId` names another organisation. This link doesn't say who sells to the company.
- **Grants.** What an organisation's reps sell to comes from its `districts` and `accounts` grants (`SalesGrant`: `_id`, `source`, `readOnly`), plus each rep's own. `POST …/{id}/accounts/query` lists every company it reaches; its `totalCount` is the reach count (`reachedAccountCount` on a query row). The company's own `salesReps` field is the older, deprecated model.
- **Deactivate vs delete.** Deactivating stops its reps from signing in as reps and keeps everything else; past orders and quotations keep the organisation. Any organisation can be deactivated or deleted, the default included — only sales reps block a delete. The delete dialog explains that and offers Deactivate, and warns before the last internal team goes (`salesOrganizationDeleteCheck` in `app/utils/sales-organization.ts`).
- **List page.** Only `POST …/query` answers the counts (`salesRepCount`, `districtCount`, `accountCount` — direct grants only), and it can't sort. A merchant has few organisations, so the list fetches one page of 1000 and sorts, pages and filters (Type, Status, Tag) in the browser. The Linked company column resolves `accountId` against the companies list.
- **Edit page** (`[id].vue`). General and Changelog tabs; Sales reps and Companies tabs come later. Create asks for name, type and (external) the linked company; tags come after create. The type shows locked after create. Save sends `name`, `active`, `tags` (the whole list, trimmed and without repeats) and `accountId` only when the link changed (`''` unlinks) — `salesOrganizationUpdateBody` in `app/utils/sales-organization.ts`, built from the form values rather than the debounced draft. `salesRepVisibility` isn't sent, so the API default applies. The summary's sales rep count (`POST /wholesale/sales-reps/query`), reach (`…/{id}/accounts/query` `totalCount`) and internal-team count (`…/query` `types: ['internal']`) load with the page; Delete shows a spinner until they're in, so it opens the right dialog first time. Turning Active off asks first and only changes the draft; Save stores it. The Changelog tab renders [`ContentChangelog`](../components/content/ContentChangelog.md) for the `salesorganization` entity.
- **Rollout.** The nav item is behind `import.meta.dev` until the sales network is complete; QA opens the pages by URL.

## API Shape Quirks

**`priceLists` type mismatch** — The response returns `CustomerPriceList[]` (objects with `_id`, `name`, `channel`, `currency`, `active`, `productCount`, `accountSpecific`, `wholesaleAccountId`, `readOnly`). Create and update requests expect `string[]` (just price list IDs).

**Connected vs own price lists** — `priceLists` mixes the company's connected lists (shared, or account lists owned by another account) with its own account lists (see [Pricing → Shared and account lists](./pricing.md#shared-and-account-lists)). The company page's **Pricing** tab splits them with `isOwnAccountPriceList(pl, company._id)`: connected lists fill the "Connected price lists" card, quick add and sidebar count; own lists are kept apart. The own lists feed the **Company set prices** card: [`useCompanyPriceLists`](../composables/useCompanyPriceLists.md) holds them (saved lists plus unsaved drafts), and the card shows them as a table — one row per channel and currency, with an Active switch (locked for a `readOnly` ERP list) that "Save company" saves before the company update (see [Pricing → Studio-managed company lists](./pricing.md#shared-and-account-lists)). "Add company price list" opens [`CompanyPriceListAddDialog`](../components/company/CompanyPriceListAddDialog.md) for a free channel and currency and adds an unsaved draft row. A Studio-managed row's X removes a draft at once and marks a saved list for deletion: it's hidden and frees its slot, and "Save company" deletes it. An ERP-controlled company (`isErpControlledCompany`: the **saved** company has an `externalId`) gets no add button, in the header or the empty state: nothing syncs prices from Studio back to the ERP, so the card shows an info notice that its prices sync one way from the external system, above the table of its ERP lists ("View prices"). Each row's "Manage prices" ("View prices" for an ERP list) opens a sub view of the Pricing tab with "Back to pricing" and that list's [`CompanyPriceListEditor`](../components/company/CompanyPriceListEditor.md) — a header card (name, channel · currency, Active badge, counts) above rules, selection and the company price grid; an ERP list shows only its searchable read-only grid. Opened sub views stay mounted in the tab's single KeepAlive child (`v-for` over opened entries, `v-show` on the active one, keyed by entry key), so edits survive going back and switching lists; they count as unsaved changes even while a list is off, and survive a company reload (e.g. after the buyer panel closes). The card notes how many buyers are restricted to their own lists while any list is active. Updates send connected ids only — the account update keeps its own lists when `priceLists` leaves them out. A buyer's `priceLists` keeps nothing back, so the buyer panel's options add the buyer's assigned account lists (the list endpoint never returns them).

**`buyers` in create/update** — `CompanyBuyerCreate` currently requires `_id: string` (marked as TODO to remove). Buyer `priceLists` follows the same pattern: objects in response, string IDs in requests.

**`salesReps` in create/update (deprecated)** — Sent as `string[]` (API usernames). Response returns `CustomerSalesRep[]` objects. Replaced by rep grants and sales coverage (see Sales representatives); the company page sends `salesReps: undefined`, which leaves the grants as they are.

**Wholesale `…/query` envelopes** — The sales-network query endpoints (`sales-districts/query`, `…/accounts/query`, `sales-reps/query`) answer `PagedResult<T>` (`items`, `page`, `pageSize`, `totalCount`, `totalPages`, `hasNextPage`, `hasPreviousPage`; pages from 1, `pageSize` at most 1000). `GET /wholesale/sales-districts` answers the collection at the endpoint itself, not `…/list`, so the repo overrides `list()`. Read them through `toItems()` and pass `suppressErrorToast: true` — they're POST reads, which the global error toast would otherwise treat as failed mutations.

**Company addresses** — A company can hold any number of addresses (`billing`, `shipping`, `billingandshipping`); checkout offers its `shipping` and `billingandshipping` ones for delivery. `PATCH /wholesale/account/{id}` with `addresses` replaces the whole list and deletes every address left out; without `addresses` it leaves them alone. The company page shows one billing and one shipping address, so on update it sends `addresses` only when an address panel changed one, and then sends every address with its own type, editing or removing only that one by `_id`.

**Field selection** — `list({ fields: ['buyers', 'salesreps'] })` and `get(id, { fields: ['buyers', 'salesreps', 'addresses', 'pricelists'] })`. Use field filters to control payload size.

**Price list edit route** — `/pricing/price-lists/[id]` — use `entityEditUrl('price_list', id)` to generate links.

## Contracts (Cross-Domain Usage)

| Type                | Used By | Purpose                             |
| ------------------- | ------- | ----------------------------------- |
| `CustomerCompany`   | Orders  | Company selection for quotations    |
| `CompanyBuyer`      | Orders  | Buyer selection for quotations      |
| `CustomerPriceList` | Pricing | Price list display on company cards |
| `Address`           | Orders  | Billing/shipping address selection  |
| `CustomerOrder`     | Orders  | Company order history display       |

## Dependencies

- **Depends on**: Pricing (price list references via `CustomerPriceList`)
- **Depended on by**: Orders (company, buyer, and address selection for quotations)

## Key Files

| Layer       | Path                                                                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Types       | `shared/types/Customer.ts`, `SalesDistrict.ts`, `SalesOrganization.ts`, `SalesRep.ts`, `SalesCoverage.ts`                                    |
| Repository  | `app/utils/repositories/customer.ts`                                                                                                         |
| Pure logic  | `shared/utils/sales-district.ts`, `shared/utils/company-sales.ts`, `app/utils/sales-organization.ts`                                         |
| Composables | `useCustomerCompanies.ts`, `useCompanyOrders.ts`, `useSalesDistricts.ts`, `useSalesDistrictDelete.ts`, `useCompanySales.ts`                  |
| Components  | `app/components/company/*`, `app/components/district/*`, `app/components/sales-organization/*`                                               |
| Pages       | `app/pages/customers/companies/index.vue`, `[id].vue`, `app/pages/customers/districts/index.vue`, `app/pages/customers/sales-organisations/` |

## Decision Log

**2025-06-01: Company groups via tags**
Rather than a dedicated "groups" entity, company groups are encoded as tags on the company. Simpler schema and API, with UI helpers to convert between tag strings and group display format.

**2025-08-01: Nested buyer CRUD under company**
Buyers are scoped to a company via `/wholesale/account/{companyId}/buyer`. This enforces the business rule that buyers always belong to a company and simplifies authorization.
