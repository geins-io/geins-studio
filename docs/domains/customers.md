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

**Sales coverage** — `customerApi.company.salesCoverage(id)` (`GET /wholesale/account/{id}/sales-coverage`) answers who sells to a company: active organisations and reps, each with `access` (`direct` / `district` / `both`) and, for reps, `grantedTo` (`salesRep` / `organization` / `both`). Coverage merges a rep's grants with its organisation's, so it can't tell a rep's own direct grant apart — the page takes direct reps from the reps' `accounts` and uses coverage only for **Through district** (not direct, `access` district or both). `splitCompanySalesReps` (`shared/utils/company-sales.ts`) does the split; [`useCompanySales`](../composables/useCompanySales.md) loads districts, reps and coverage in `parseEntityData` (districts only in the create form) and saves grants before the company update, like the company's price lists. The field's unsaved changes are measured against the loaded grants (`excludeSaveFields: ['salesReps']` + `externalChanges`), not the snapshot, and a failed save re-reads them: grants that went through stay saved even when the company update fails. The summary's **Sales** section shows District, Sales reps and Through district (the last only while the district is unchanged — it's known for the saved one).

**Company groups** — Implemented via the `tags` field on the company. The UI converts between tag strings and "company groups" display format using `extractCompanyGroupsFromTags()` / `convertCompanyGroupsToTags()`.

**VAT validation** — `validateVatNumber(vatNumber)` calls the VIES service to validate EU VAT numbers, returning `CustomerVatValidation` with validation status, name, and address.

**Districts** — The merchant's own groups of companies (`/customers/districts`, registry key `district`, API `/wholesale/sales-districts`), shared by the internal sales team and every partner. A company is in at most one district; a sales organisation or rep granted a district can act for every company in it. The list (`customerApi.salesDistrict.query`, all pages, client-side filter) shows name, companies (`accountCount`) and a lock on read-only ones; the name and the row menu's Edit open [`DistrictPanel`](../components/district/DistrictPanel.md) — districts have no page of their own. The panel renames (`PATCH`, name only) and lists, read-only, the companies placed in it ([`DistrictCompanies`](../components/district/DistrictCompanies.md)) and who holds it: organisations through their `districts` grants (fetched whole and filtered — no API filter) and reps holding it directly (`salesRep.query({ salesDistrictIds })`; a grant through the rep's organisation doesn't count there). Placing companies happens on the company (Phase 4); granting on the organisation or rep (Phase 3). Nav item is dev-only until Phase 3.

**District delete rule** — `getDistrictDeleteBlock` (`shared/utils/sales-district.ts`) mirrors the API: refused when the district is `readOnly` (422), has companies placed (409), or a rep holds a read-only grant to it (422). Otherwise deleting takes its grants with it — the confirm names how many organisations and reps lose it. [`useSalesDistrictDelete`](../composables/useSalesDistrictDelete.md) picks the refused or confirm dialog before opening.

**Read-only (`source`) records** — Districts, placements and grants carry `source` (`sonora` for API-made, `monitor` for imported) and `readOnly`. Decide what can change by `readOnly`, never by `source` (more systems may appear); show the source only as a label (`formatSalesSource`).

## API Shape Quirks

**`priceLists` type mismatch** — The response returns `CustomerPriceList[]` (objects with `_id`, `name`, `channel`, `currency`, `active`, `productCount`, `accountSpecific`, `wholesaleAccountId`, `readOnly`). Create and update requests expect `string[]` (just price list IDs).

**Connected vs own price lists** — `priceLists` mixes the company's connected lists (shared, or account lists owned by another account) with its own account lists (see [Pricing → Shared and account lists](./pricing.md#shared-and-account-lists)). The company page's **Pricing** tab splits them with `isOwnAccountPriceList(pl, company._id)`: connected lists fill the "Connected price lists" card, quick add and sidebar count; own lists are kept apart. The own lists feed the **Company set prices** card: [`useCompanyPriceLists`](../composables/useCompanyPriceLists.md) holds them (saved lists plus unsaved drafts), and the card shows them as a table — one row per channel and currency, with an Active switch (locked for a `readOnly` ERP list) that "Save company" saves before the company update (see [Pricing → Studio-managed company lists](./pricing.md#shared-and-account-lists)). "Add company price list" opens [`CompanyPriceListAddDialog`](../components/company/CompanyPriceListAddDialog.md) for a free channel and currency and adds an unsaved draft row. A Studio-managed row's X removes a draft at once and marks a saved list for deletion: it's hidden and frees its slot, and "Save company" deletes it. An ERP-controlled company (`isErpControlledCompany`: the **saved** company has an `externalId`) gets no add button, in the header or the empty state: nothing syncs prices from Studio back to the ERP, so the card shows an info notice that its prices sync one way from the external system, above the table of its ERP lists ("View prices"). Each row's "Manage prices" ("View prices" for an ERP list) opens a sub view of the Pricing tab with "Back to pricing" and that list's [`CompanyPriceListEditor`](../components/company/CompanyPriceListEditor.md) — a header card (name, channel · currency, Active badge, counts) above rules, selection and the company price grid; an ERP list shows only its searchable read-only grid. Opened sub views stay mounted in the tab's single KeepAlive child (`v-for` over opened entries, `v-show` on the active one, keyed by entry key), so edits survive going back and switching lists; they count as unsaved changes even while a list is off, and survive a company reload (e.g. after the buyer panel closes). The card notes how many buyers are restricted to their own lists while any list is active. Updates send connected ids only — the account update keeps its own lists when `priceLists` leaves them out. A buyer's `priceLists` keeps nothing back, so the buyer panel's options add the buyer's assigned account lists (the list endpoint never returns them).

**`buyers` in create/update** — `CompanyBuyerCreate` currently requires `_id: string` (marked as TODO to remove). Buyer `priceLists` follows the same pattern: objects in response, string IDs in requests.

**`salesReps` in create/update (deprecated)** — Sent as `string[]` (API usernames). Response returns `CustomerSalesRep[]` objects. Replaced by rep grants and sales coverage (see Sales representatives); the company page sends `salesReps: undefined`, which leaves the grants as they are.

**Wholesale `…/query` envelopes** — The sales-network query endpoints (`sales-districts/query`, `…/accounts/query`, `sales-reps/query`) answer `PagedResult<T>` (`items`, `page`, `pageSize`, `totalCount`, `totalPages`, `hasNextPage`, `hasPreviousPage`; pages from 1, `pageSize` at most 1000). `GET /wholesale/sales-districts` answers the collection at the endpoint itself, not `…/list`, so the repo overrides `list()`. Read them through `toItems()` and pass `suppressErrorToast: true` — they're POST reads, which the global error toast would otherwise treat as failed mutations.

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

| Layer       | Path                                                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| Types       | `shared/types/Customer.ts`, `SalesDistrict.ts`, `SalesOrganization.ts`, `SalesRep.ts`, `SalesCoverage.ts`                   |
| Repository  | `app/utils/repositories/customer.ts`                                                                                        |
| Pure logic  | `shared/utils/sales-district.ts`, `shared/utils/company-sales.ts`                                                           |
| Composables | `useCustomerCompanies.ts`, `useCompanyOrders.ts`, `useSalesDistricts.ts`, `useSalesDistrictDelete.ts`, `useCompanySales.ts` |
| Components  | `app/components/company/CompanyBuyerPanel.vue`, `app/components/district/*`                                                 |
| Pages       | `app/pages/customers/companies/index.vue`, `[id].vue`, `app/pages/customers/districts/index.vue`                            |

## Decision Log

**2025-06-01: Company groups via tags**
Rather than a dedicated "groups" entity, company groups are encoded as tags on the company. Simpler schema and API, with UI helpers to convert between tag strings and group display format.

**2025-08-01: Nested buyer CRUD under company**
Buyers are scoped to a company via `/wholesale/account/{companyId}/buyer`. This enforces the business rule that buyers always belong to a company and simplifies authorization.
