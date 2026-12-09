# Customers Domain

> Company (wholesale account) management: companies, buyers, sales reps, addresses, and price list assignments.
> For system architecture, see `ARCHITECTURE.md`. For app-level routing, see `APP.md`.

---

## Purpose

The Customers domain manages B2B wholesale accounts. A company is the central entity, with buyers (contact persons who place orders), sales representatives, billing/shipping addresses, and assigned price lists.

## Key Concepts

**Company ↔ Buyer relationship** — Companies have multiple buyers. Buyers are scoped to a company and can be assigned dedicated price lists (`restrictToDedicatedPriceLists`). Buyer CRUD is nested under the company: `/wholesale/account/{companyId}/buyer`.

**Sales representatives** — Sales reps are lightweight references (`firstName`, `lastName`, `phone`, `accountIds`) linked to companies.

**Company groups** — Implemented via the `tags` field on the company. The UI converts between tag strings and "company groups" display format using `extractCompanyGroupsFromTags()` / `convertCompanyGroupsToTags()`.

**VAT validation** — `validateVatNumber(vatNumber)` calls the VIES service to validate EU VAT numbers, returning `CustomerVatValidation` with validation status, name, and address.

**Districts** — The merchant's own groups of companies (`/customers/districts`, registry key `district`, API `/wholesale/sales-districts`), shared by the internal sales team and every partner. A company is in at most one district; a sales organisation or rep granted a district can act for every company in it. The list (`customerApi.salesDistrict.query`, all pages, client-side filter) shows name, companies (`accountCount`) and a lock on read-only ones; the name and the row menu's Edit open [`DistrictPanel`](../components/district/DistrictPanel.md) — districts have no page of their own. The panel renames (`PATCH`, name only) and lists, read-only, the companies placed in it ([`DistrictCompanies`](../components/district/DistrictCompanies.md)) and who holds it: organisations through their `districts` grants (fetched whole and filtered — no API filter) and reps holding it directly (`salesRep.query({ salesDistrictIds })`; a grant through the rep's organisation doesn't count there). Placing companies happens on the company (Phase 4); granting on the organisation or rep (Phase 3). Nav item is dev-only until Phase 3.

**District delete rule** — `getDistrictDeleteBlock` (`shared/utils/sales-district.ts`) mirrors the API: refused when the district is `readOnly` (422), has companies placed (409), or a rep holds a read-only grant to it (422). Otherwise deleting takes its grants with it — the confirm names how many organisations and reps lose it. [`useSalesDistrictDelete`](../composables/useSalesDistrictDelete.md) picks the refused or confirm dialog before opening.

**Read-only (`source`) records** — Districts, placements and grants carry `source` (`sonora` for API-made, `monitor` for imported) and `readOnly`. Decide what can change by `readOnly`, never by `source` (more systems may appear); show the source only as a label (`formatSalesSource`).

## API Shape Quirks

**`priceLists` type mismatch** — The response returns `CustomerPriceList[]` (objects with `_id`, `name`, `channel`, `currency`, `active`, `productCount`, `accountSpecific`, `wholesaleAccountId`, `readOnly`). Create and update requests expect `string[]` (just price list IDs).

**Connected vs own price lists** — `priceLists` mixes the company's connected lists (shared, or account lists owned by another account) with its own account lists (see [Pricing → Shared and account lists](./pricing.md#shared-and-account-lists)). The company page's **Pricing** tab splits them with `isOwnAccountPriceList(pl, company._id)`: connected lists fill the "Connected price lists" card, quick add and sidebar count; own lists are kept apart. The own lists feed the **Company set prices** card: [`useCompanyPriceLists`](../composables/useCompanyPriceLists.md) holds them (saved lists plus unsaved drafts), and the card shows them as a table — one row per channel and currency, with an Active switch (locked for a `readOnly` ERP list) that "Save company" saves before the company update (see [Pricing → Studio-managed company lists](./pricing.md#shared-and-account-lists)). "Add company price list" opens [`CompanyPriceListAddDialog`](../components/company/CompanyPriceListAddDialog.md) for a free channel and currency and adds an unsaved draft row. A Studio-managed row's X removes a draft at once and marks a saved list for deletion: it's hidden and frees its slot, and "Save company" deletes it. An ERP-controlled company (`isErpControlledCompany`: the **saved** company has an `externalId`) gets no add button, in the header or the empty state: nothing syncs prices from Studio back to the ERP, so the card shows an info notice that its prices sync one way from the external system, above the table of its ERP lists ("View prices"). Each row's "Manage prices" ("View prices" for an ERP list) opens a sub view of the Pricing tab with "Back to pricing" and that list's [`CompanyPriceListEditor`](../components/company/CompanyPriceListEditor.md) — a header card (name, channel · currency, Active badge, counts) above rules, selection and the company price grid; an ERP list shows only its searchable read-only grid. Opened sub views stay mounted in the tab's single KeepAlive child (`v-for` over opened entries, `v-show` on the active one, keyed by entry key), so edits survive going back and switching lists; they count as unsaved changes even while a list is off, and survive a company reload (e.g. after the buyer panel closes). The card notes how many buyers are restricted to their own lists while any list is active. Updates send connected ids only — the account update keeps its own lists when `priceLists` leaves them out. A buyer's `priceLists` keeps nothing back, so the buyer panel's options add the buyer's assigned account lists (the list endpoint never returns them).

**`buyers` in create/update** — `CompanyBuyerCreate` currently requires `_id: string` (marked as TODO to remove). Buyer `priceLists` follows the same pattern: objects in response, string IDs in requests.

**`salesReps` in create/update** — Sent as `string[]` (account IDs). Response returns full `CustomerSalesRep[]` objects.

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

| Layer       | Path                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| Types       | `shared/types/Customer.ts`, `SalesDistrict.ts`, `SalesOrganization.ts`, `SalesRep.ts`                 |
| Repository  | `app/utils/repositories/customer.ts`                                                                  |
| Pure logic  | `shared/utils/sales-district.ts`                                                                      |
| Composables | `useCustomerCompanies.ts`, `useCompanyOrders.ts`, `useSalesDistricts.ts`, `useSalesDistrictDelete.ts` |
| Components  | `app/components/company/CompanyBuyerPanel.vue`, `app/components/district/*`                           |
| Pages       | `app/pages/customers/companies/index.vue`, `[id].vue`, `app/pages/customers/districts/index.vue`      |

## Decision Log

**2025-06-01: Company groups via tags**
Rather than a dedicated "groups" entity, company groups are encoded as tags on the company. Simpler schema and API, with UI helpers to convert between tag strings and group display format.

**2025-08-01: Nested buyer CRUD under company**
Buyers are scoped to a company via `/wholesale/account/{companyId}/buyer`. This enforces the business rule that buyers always belong to a company and simplifies authorization.
