# Pricing Domain

> Price list management: lists, per-product pricing, volume pricing rules, and live preview.
> For system architecture, see `ARCHITECTURE.md`. For app-level routing, see `APP.md`.

---

## Purpose

The Pricing domain manages price lists — named collections of product prices scoped to a channel and currency. Each price list can have per-product pricing, global and per-product volume pricing rules, and automatic product inclusion via selection queries. Companies are assigned price lists to control what prices their buyers see.

## Key Concepts

**Price list ↔ Product relationship** — A price list contains `PriceListProduct` entries. Each entry specifies a product's price, margin, discount percentage, and pricing mode. Products can be added manually or automatically via `productSelectionQuery` + `autoAddProducts`.

**Pricing modes** (`PriceListPriceMode`) — `fixed` (explicit price), `margin` (markup over purchase price), `discount` (percentage off regular price), `rule` (volume pricing), `auto` / `autoRule` / `autoFixed` (system-calculated), `autoForced` (opted out of a rule: the regular price, whatever rules apply). The mode controls which fields are editable in the products table.

**Opted-out products** (`autoForced`) — The API opts a product out when its `autoRule` row is deleted, and reads a row sent back without a price as an opt-in. So Studio leaves `autoForced` rows out of the edited rows (`usePriceListPreview`), and sends one only when the merchant opts the product back in: "Apply and overwrite" on the rule, or removing the price break in the volume pricing panel. Both go through `optInPriceListProducts` (`shared/utils/price-list.ts`), which deletes the row by `_id`, so it also works when the same save moves the rule to another quantity. Shared and company price lists use the same editor.

**Pricing bases** — A discount works from the product's price (`regularPrice`) and a margin from its purchase price (`purchasePrice`). Without its base (absent, `null` or `0`) a field can't set a list price, so the editor disables it: per product, the grid's discount / margin inputs and the same inputs in the volume pricing panel; for the whole list, the "Calculate by" option, only when no product has the base. A fixed list price needs neither. `getUnavailablePriceListFields` / `getUnavailablePriceListRuleModes` (`shared/utils/price-list.ts`) work this out.

**Volume pricing rules** (`PriceListRule`) — Quantity-based pricing tiers. Each rule specifies a `quantity` threshold and a `margin`, `discountPercent`, or `price`. Rules can be global (applied to all products) or per-product. The `lastFieldChanged` tracks which field was most recently edited for UI calculation logic.

**Preview** — Two preview endpoints:

- `POST /product/pricelist/{id}/preview` — Preview the entire price list with proposed changes
- `POST /product/pricelist/preview` — Preview a list that isn't saved yet (same `{ priceList, batchQuery }` body). Echoes `wholesaleAccountId` without checking the account or its free slot; create does both. Never send back the `new_`-prefixed ids a preview returns
- `POST /product/pricelist/{id}/previewprice` — Preview a single product's calculated price. Only for products in a saved list, and ignores rules; a new list works the values out locally (`calculatePriceListPrices`)

**Query** — `POST /product/pricelist/{id}/query` returns a saved list's rows read-only (needs only read access). `productApi.priceList.id(id).query(batchQuery, options)` with `batchQueryNoPagination` and `fields: ['products', 'productinfo']` returns the list's **stored** rows; feed them to `transformProductsForList`. Used where nothing is previewed (the company Company set prices grid, the read-only price list editor). It never resolves the selection query.

**Retired ERP lists** — an ERP import retires a list by setting `active: false` and deleting its rows on purpose, so `query` correctly returns none. Treat an inactive read-only list as retired: show no rows, and never preview or otherwise resolve its selection. Lists retired before a backend fix still carry a stale `productSelectionQuery` and `productCount` from before they were retired, so don't trust either on an inactive read-only list. An inactive list with rows (QA list 21) got them from a save through the product API, not from the import.

**Copy** — `POST /product/pricelist/{id}/copy` creates a duplicate price list. Accessed via `productApi.priceList.id(id).copy()`. A copy is always a shared list.

## Shared and account lists

There are two kinds of price list. A **shared** list can be assigned to any number of wholesale accounts (companies). An **account list** belongs to exactly one account and holds the prices agreed with it; an account owns at most one per channel and currency. Every price list response, on both `product/pricelist` and `wholesale/account`, says which kind it is:

| Field                | Shared list         | Account list                      |
| -------------------- | ------------------- | --------------------------------- |
| `accountSpecific`    | `false`             | `true`                            |
| `wholesaleAccountId` | `""` (never `null`) | the owning account's `_id`        |
| `readOnly`           | usually `false`     | `true` when an ERP import owns it |

Branch on `accountSpecific` — never null-check `wholesaleAccountId`. `isOwnAccountPriceList(priceList, accountId)` (`#shared/utils/price-list`) answers "is this the account's own list". A list with `accountSpecific: true` and a different owner was assigned here from another account and behaves like a shared list in that account's UI.

- **Finding them** — account lists never appear in `GET product/pricelist/list` or a product's `pricelists`. Start from the account: `GET wholesale/account/{id}?fields=pricelists` returns shared and account lists mixed.
- **Creating** — `POST product/pricelist` with `wholesaleAccountId` (and `active: true`; lists are inactive by default) creates an account list and assigns it. The owner is fixed: `PATCH` ignores `wholesaleAccountId`, so sending a GET body back is safe. That's why `wholesaleAccountId`/`readOnly` are optional on `ProductPriceListBase` (create bodies omit them) and required only on the `ProductPriceList` response.
- **Account updates** keep the account's own lists even when `priceLists` leaves them out, so the company page sends connected (shared) ids only. **Buyer updates** keep nothing back: a list left out of a buyer's `priceLists` is removed from that buyer, account lists included. An account list assigned to a buyer has no pricing effect (see restricted buyers below), but Studio still keeps such assignments on save — the company page's `buyerPriceListOptions` feeds them to the buyer panel — so it never drops data silently.
- **Renamed fields** — earlier builds sent `customerId`/`customerSpecific` on price lists; both are gone. Use `wholesaleAccountId`/`accountSpecific`.

**Studio-managed company lists** — the company Pricing tab holds the company's own lists in [`useCompanyPriceLists`](../composables/useCompanyPriceLists.md): one entry per saved list, plus unsaved drafts. A list's switch maps to its `active` and saves with "Save company": `handleUpdateCompany` validates, saves the dirty lists one at a time in table order (`save()`), then the company (`fields: ['all']`, whose reload brings the lists back). The "Company set prices" card lists them in a table (`TableMode.Simple`): one "Channel and currency" cell (channel, then ` · {currency}` muted; an inactive ERP list adds "Inactive in the external system" under it), products (`productCount`), an Active switch (disabled with a lock and a "Managed externally" tooltip for read-only lists) and the row actions — "View prices" (`Eye`) for an ERP list; for a Studio-managed list a `ButtonGroup` of "Manage prices" (`SquarePen`) and an icon-only X ("Delete company price list" tooltip and `aria-label`) — where "Manage prices" and "View prices" open the list's sub-page. "Add company price list" (card header, and the table's empty state; not for an ERP-controlled company, below) opens [`CompanyPriceListAddDialog`](../components/company/CompanyPriceListAddDialog.md) with the free slots (below); Continue adds an active draft row and opens its sub-page, and "Save company" creates it (the page's unsaved-changes state shows it isn't saved yet). The dialog's "Start from" can base the draft on a shared list in the same channel and currency (below); otherwise Continue calls no API and the list starts empty. The button is disabled, with a tooltip, when no slot is free. The X on a draft drops it locally (asking first when its prices were edited). The X on a saved list asks nothing: `markForDeletion` hides it, frees its slot and closes its sub-page, and "Save company" deletes it (`DELETE product/pricelist/{id}`) before any create, so a draft in the freed slot doesn't get a `409`. Leaving without saving brings it back. Per list, `getCompanyPriceListSaveAction(list, active, contentDirty)` (`#shared/utils/price-list`) picks the call — a draft always creates — and `companyPriceListCreateBody` / `companyPriceListUpdateBody` build its body from explicit fields, never a GET body:

- **Create** (a draft) — `POST product/pricelist` with `wholesaleAccountId`, the draft's channel and currency, `exVat: true`, and `autoAddProducts: false` so the list starts empty. `name` is `{company name} {currency}` (`companyPriceListName`); `identifier` is `{externalId}-{currency}` (`companyPriceListIdentifier`) and left out when the company has no `externalId`. When the company has more than one channel, both include the channel — `{company name} {channel name} {currency}` and `{externalId}-{channelId}-{currency}` (pass `channelName` to `companyPriceListCreateBody`) — or two lists in one currency would clash on the identifier (backend to confirm this extension of the rule). The rule reads the channel count at create time, so a company that gains a second channel keeps its earlier lists as named (`Acme SEK`) while new ones include the channel (`Acme Sweden SEK`); harmless, since nothing clashes. A taken channel/currency slot or identifier answers `409`. `active` defaults to `true`; a draft switched off creates with `active: false`. With edited content (`PriceListContent`: `rules`, `productSelectionQuery`, `products`), the body adds the rules without `_id`, the whole selection, and only the rows that carry a price.
- **Create from another list** — `POST .../copy` always makes a shared list, so a company list started from a shared one is a create like the one above with the source's content: on Continue, `useCompanyPriceLists`' `loadSource` reads the source's rules and selection (`fields: ['rules', 'selectionquery']`) and all its rows (`query`, `fields: ['products']`), and `companyPriceListContentFromSource` keeps the rules without `_id`, the selection as it is, and only the manual rows (`fixed`, `margin` or `discount`, volume breaks included) with `productId`, `staggeredCount` and their mode's price. Rule and auto rows are left out; the new list works them out again. The draft gets that content with `contentDirty: true` and the source's `exVat` (`companyPriceListCreateBody`'s `exVat`), so its sub-page opens with those prices. No `_id` goes in the body: a GET body posted back fails. A failed read keeps the dialog open with an inline error (neither read toasts).
- **Update** (list exists, content edited) — `PATCH product/pricelist/{id}` with `rules`, `productSelectionQuery` and `products` under the PATCH rules below, plus `active` when the switch changed too.
- **Activate / deactivate** (list exists, switch changed) — `PATCH product/pricelist/{id}` with `{ active }` only. Off keeps the list and its prices.
- **None** — the switch matches the list, or the list is read-only (`PATCH` on it answers `422`).

**Free slots** — an account owns at most one list per channel and currency. `getFreeCompanyPriceListSlots(channels, getCurrencies, taken)` lists the slots still open for a new company list: per channel (the company's saved `channels`, compared as strings), that channel's currencies minus the `taken` slots — saved lists, ERP and Studio-managed, plus unsaved drafts. Channels with nothing free are left out. `isCompanyPriceListEntryDirty(entry)` tells whether one list has something to save: it's a draft, its `active` differs from the saved list, or its content was edited; a read-only list never does.

The content comes from the Pricing tab's [`CompanyPriceListEditor`](../components/company/CompanyPriceListEditor.md) (`v-model:content`, `v-model:dirty` on the entry), and counts even while the list is inactive. Create and update ask for `fields: ['rules', 'selectionquery']`; once a list saves, its entry takes the response (a draft keeps its key, so its editor stays mounted) and the page calls that editor's `afterSave(saved)` (new rule `_id`s, a rebuilt baseline) before the next list, so a later failure doesn't re-send it. A switch-only save leaves the editor's in-memory edits alone.

**Price list content PATCH rules** — from the product API swagger (`PATCH /product/pricelist/{priceListId}`). The PATCH is partial: a property left out or `null` is kept, so a content field Studio leaves `undefined` stays as saved.

- **`productSelectionQuery`** replaces the saved query entirely. Products that no longer match are removed from the list; matched products without a `products` entry are added at `staggeredCount: 1` in auto. Send the whole query.
- **`rules`** replace the saved rules, and a rule left out is deleted, so send them all, saved ones with their `_id`. New rules apply to products in auto. The request rule has `quantity`, `margin` and `discountPercent` only, no `price`.
- **`products`** is an upsert, not a replace: a row is matched by `_id` or by `productId` + `staggeredCount` (Studio uses the pair, plus the `_id` to opt a product back in to a rule), and a product left out keeps its saved values. So send every manual row Studio changed:
  - a bare `{ productId, staggeredCount }` with no price field resets the row to auto;
  - `delete: true` removes a volume break, and only works for `staggeredCount > 1`; a product leaves the list only by falling out of the selection;
  - only the price field of the row's mode is set: `price` (fixed), `margin` or `discountPercent`. A GET row carries all three, so its `priceMode` picks one;
  - a row can't add a product the selection doesn't match.
- **`autoAddProducts`** "automatically add[s] any new products" to a category or brand list. Products the selection matches are added on save anyway, so a company list created with `autoAddProducts: false` still gets them, but not products created later.

Not stated in the swagger, to confirm with the backend: that `rules: []` deletes every rule; which products "with an explicit rule" revert to auto when rules change (those on a deleted rule, or all of them); and that a `POST` with a selection adds the matched products the way `PATCH` does, with `autoAddProducts: false`.

If a list call fails, the save stops there, before the remaining lists and the company update (the global API error toast shows why). The lists saved before it are clean, so a retry only re-sends the rest. Unsaved switches, drafts and content count through `useEntityEdit`'s `externalChanges` (`hasChanges`) and survive a company reload — `parseEntityData` runs again after the buyer panel closes, and `merge` keeps them.

Each sub-page's header summarises its list from `GET product/pricelist/{id}?fields=counts`: `manualPriceProductCount` (products with a price of their own: fixed, margin, discount or rule) and `volumePriceProductCount` (products with a price at a quantity above 1). Both are `null` unless `counts` is requested; `getPriceListSummaryCounts` hides the counts line while either is `null`, and a failed read leaves them out.

**ERP-controlled companies** — a company whose **saved** `externalId` is set (`isErpControlledCompany`, `#shared/utils/price-list`; the backend's marker) gets its company lists from the ERP import. Nothing syncs prices from Studio back to the ERP, so Studio adds none: the card has no "Add company price list" (header or empty state) and shows an info notice that company set prices sync one way, from the external system. Its ERP lists show as usual, with "View prices" and the read-only sub-page. The page reads the saved company, so typing an `externalId` changes the card only after "Save company".

Above the table, while any list is active, the card notes the buyers with `restrictToDedicatedPriceLists` (see restricted buyers below).

An inactive ERP list stays in the table with its switch off and locked; its read-only sub-page says the list is inactive in the external system and has to be activated there.

**Read-only lists and `force`** — `readOnly: true` means an ERP import maintains the list (today the Monitor import: identifiers `MON-` for shared, `MONC-` for account lists; branch on `readOnly`, not the prefix). `PATCH` and `DELETE` answer `422` unless the request has `?force=true`. A forced edit is undone by the next import, and a forced delete is permanent (a re-import gets a new id). Studio never sends `force`: nothing syncs prices from Studio back to the ERP, so these lists stay fully locked. On the price list page (`[id].vue`) a read-only list gets a lock notice in the summary, naming the system when it's known (`managed_externally_in`, else `managed_externally`; the company's Pricing tab does the same); its fields are view-only, and its products tab shows only the searchable grid (`setupReadOnlyPriceListColumns`, volume pricing in the read-only panel) — no rules card and no `Selector`, since an import owns the rows; Save, Delete and the active switch are disabled; Copy still works (a copy is an editable shared list). Its rows load from `query`, not preview: there's nothing to preview, and an ERP list may have no selection query. Account lists never open here: `GET product/pricelist/list` leaves them out, so the price lists page has no account-specific or owner column and the summary no owner row; they live on their company's Pricing tab. The price lists page puts a lock after a read-only list's name (`columnLocks`): "Maintained in Monitor" on hover for the Monitor import's identifiers (`getPriceListSource`; the API has no `source` on price lists), else the general "managed externally" text. It hides the read-only column by default and disables the Delete row action.

**Which price wins** — for the products and quantity tiers it prices, an account list beats the catalog price and every shared list, even a cheaper one (`forced` has no effect on an account list). Storefront order:

1. An `x-prices` token or a configured-product (CPQ) price
2. The account's own list
3. Lists assigned directly to the buyer, and forced lists
4. The cheapest shared list assigned to the account
5. The catalog price

Quotations rank one step differently: a list assigned to the buyer comes first, then the account list, then shared lists. The most specific list that prices a product wins even when a broader one is cheaper.

**Restricted buyers** — a buyer with `restrictToDedicatedPriceLists` is priced only from the lists assigned to it and never gets the account's own list, ERP or Studio-managed (step 2 is skipped). Assigning the account list to such a buyer doesn't work either; to give a restricted buyer special prices, create a normal shared list and put it in the buyer's `priceLists`. This applies in the storefront today. Quotations follow once PLA-893 ships; until then a quote for a restricted buyer can still use the account list.

## Composable Architecture

The pricing domain has the most composables (7), each with a focused responsibility:

| Composable                  | Purpose                                                                   |
| --------------------------- | ------------------------------------------------------------------------- |
| `usePriceListEditor`        | The "Products & pricing" editor of one list, wiring the composables below |
| `usePriceListProducts`      | Product selection and CRUD within a price list                            |
| `usePriceListProductsTable` | Column definitions and table interactions for the products table          |
| `usePriceListRules`         | Global volume pricing rule management                                     |
| `usePriceListVolumePricing` | Per-product volume pricing panel interactions                             |
| `usePriceListPreview`       | Preview endpoint calls and result handling                                |
| `usePriceListPendingFields` | Which grid price fields a row edit's preview is still working out         |
| `usePrice`                  | Price/currency formatting and conversion utilities                        |

`usePriceListEditor` composes the rest (hosts: the price list page and the company page's `CompanyPriceListEditor`): `usePriceListProducts` manages the data, `usePriceListProductsTable` renders it, `usePriceListRules`/`usePriceListVolumePricing` handle the rules UI, and `usePriceListPreview` coordinates live calculations. It takes its list as input (an id and a draft it reads channel, currency and VAT from and writes rules, selection and products to), and `<PriceListEditor :editor>` renders it, so any page can host a list's editor.

The price list page (`[id].vue`) creates the editor in its own setup — the tab is lazily mounted, and the editor's first preview sets the page's clean baseline — seeds it from `parseEntityData`, loads it in `onMounted`, and calls `afterSave()` after `updateEntity`. Dirty state there stays with `useEntityEdit`'s snapshot; a host without one can use the editor's `content` / `isDirty`.

## Contracts (Cross-Domain Usage)

| Type                | Used By       | Purpose                                       |
| ------------------- | ------------- | --------------------------------------------- |
| `ProductPriceList`  | Customers     | Price list assignment to companies            |
| `CustomerPriceList` | Customers     | Slimmed-down price list view on company cards |
| `PriceListProduct`  | Pricing pages | Per-product pricing rows                      |
| `PriceListRule`     | Pricing pages | Volume pricing tiers                          |

## Dependencies

- **Depends on**: Products (product data, SKU pricing, categories for selectors)
- **Depended on by**: Customers (price list assignment), Orders (quotation item pricing via price lists)

## Key Files

| Layer       | Path                                                                                                                                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types       | `shared/types/Product.ts` (price list types colocated with product types)                                                                                                                                           |
| Utils       | `shared/utils/price-list.ts` (`isOwnAccountPriceList`, `getUnavailablePriceListFields`)                                                                                                                             |
| Repository  | `app/utils/repositories/product.ts` (`.priceList` sub-repo)                                                                                                                                                         |
| Composables | `usePriceListEditor.ts`, `usePriceListProducts.ts`, `usePriceListProductsTable.ts`, `usePriceListRules.ts`, `usePriceListVolumePricing.ts`, `usePriceListPreview.ts`, `usePriceListPendingFields.ts`, `usePrice.ts` |
| Components  | `app/components/price-list/`                                                                                                                                                                                        |
| Pages       | `app/pages/pricing/price-lists/index.vue`, `[id].vue`                                                                                                                                                               |

## Decision Log

**2025-07-01: Price list types colocated in Product.ts**
Price lists are tightly coupled to products (each price list contains product pricing entries). Keeping the types in `Product.ts` reflects this relationship and avoids circular imports.

**2026-10-26: Account lists kept apart from connected lists**
A company's own account lists are not "connected" lists: they can't be added or removed through `priceLists`, and they outrank shared lists. The company Pricing tab splits them out so the connected-lists card, quick add and save only ever touch shared ids, and the own lists feed the Company set prices card.

**2025-08-01: Six composables for separation of concerns**
The pricing page is the most complex in the app. Splitting into focused composables (products, products-table, rules, volume-pricing, preview, price-formatting) keeps each unit testable and avoids a monolithic page script.
