# Changelog

## v0.9.2 - 2026-12-18

### 🐛 Bug Fixes

- Security — the build toolchain is updated to clear a critical advisory in Vite ([#592](https://github.com/geins-io/geins-studio/pull/592))

### 🏡 Chore

- Node pinned to 24.x, matching the Docker image and CI ([#592](https://github.com/geins-io/geins-studio/pull/592))

### ❤️ Contributors

- Patrik Nyfeldt ([@patrik-nyfeldt](https://github.com/patrik-nyfeldt))

## v0.9.1 - 2026-12-14

### 🐛 Bug Fixes

- Companies — the list no longer shows credit limit, sales district ID and sales organization ID columns ([#565](https://github.com/geins-io/geins-studio/pull/565))
- Lists — other fields the API adds before Studio supports them start hidden on the companies, quotations, price lists and channels lists, and can be turned on from Column options. Saved column options on these four lists reset once to the new defaults ([#565](https://github.com/geins-io/geins-studio/pull/565))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.9.0 - 2026-11-20

### 🚀 Enhancements

- **Auth & security hardening** — sign-in tokens stay on the server, logout ends the session at Geins, and a Content Security Policy is enforced ([#508](https://github.com/geins-io/geins-studio/pull/508), [#530](https://github.com/geins-io/geins-studio/pull/530))
- Status colors — new colors for status and asset type badges, filled callouts and a calmer error toast ([#538](https://github.com/geins-io/geins-studio/pull/538))
- Channels — search all Google Fonts in the font pickers ([#531](https://github.com/geins-io/geins-studio/pull/531))
- Quotations — the ref number is a default, searchable column in the list ([#533](https://github.com/geins-io/geins-studio/pull/533))
- Quotations — sent and received messages have their own colors ([#532](https://github.com/geins-io/geins-studio/pull/532))

### 🐛 Bug Fixes

- Login — a background tab no longer logs you out after sleep ([#535](https://github.com/geins-io/geins-studio/pull/535))
- Channels — a rejected save shows the API's reason instead of "Unknown error" ([#529](https://github.com/geins-io/geins-studio/pull/529))
- Languages — English shows the US flag ([#534](https://github.com/geins-io/geins-studio/pull/534))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.8.0 - 2026-11-16

### 🚀 Enhancements

- **Quotation requests and revisions** — answer buyer requests with Create offer and revise sent quotations as linked versions, with a version picker and one message thread for all versions. Quotations also get order details, a free-text owner and a reorganized Summary ([#506](https://github.com/geins-io/geins-studio/pull/506), [#509](https://github.com/geins-io/geins-studio/pull/509), [#510](https://github.com/geins-io/geins-studio/pull/510), [#511](https://github.com/geins-io/geins-studio/pull/511), [#512](https://github.com/geins-io/geins-studio/pull/512), [#515](https://github.com/geins-io/geins-studio/pull/515), [#516](https://github.com/geins-io/geins-studio/pull/516), [#518](https://github.com/geins-io/geins-studio/pull/518), [#519](https://github.com/geins-io/geins-studio/pull/519), [#520](https://github.com/geins-io/geins-studio/pull/520), [#522](https://github.com/geins-io/geins-studio/pull/522), [#524](https://github.com/geins-io/geins-studio/pull/524), [#525](https://github.com/geins-io/geins-studio/pull/525))
- Workflows — the HTTP Request step can save its response as a file, for a later step such as Upload Asset ([#517](https://github.com/geins-io/geins-studio/pull/517))

### 🐛 Bug Fixes

- Companies — the sales rep dropdown no longer offers API users ([#501](https://github.com/geins-io/geins-studio/pull/501))
- Quotations — status changes and messages are no longer sent without an author when your user fails to load; you get an error and can try again ([#521](https://github.com/geins-io/geins-studio/pull/521))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))
- 🧙‍♂️mandery ([@jmandery](https://github.com/jmandery))

## v0.7.1 - 2026-11-12

### 🐛 Bug Fixes

- Login — the link in the forgot password email opens the live site again instead of `localhost` ([#513](https://github.com/geins-io/geins-studio/pull/513))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.7.0 - 2026-11-09

### 🚀 Enhancements

- **Company set prices** — new Pricing tab on the company page (formerly Price lists) for prices that apply to one company: add several company price lists from a dialog or start one from a shared list, edit each in its own sub view and delete it from its row; switch Studio-managed set prices on and off, with a summary; ERP-maintained lists show read-only with their volume pricing, plus notices for ERP companies, external systems and restricted buyers; connected price lists sit in their own card ([#453](https://github.com/geins-io/geins-studio/pull/453), [#455](https://github.com/geins-io/geins-studio/pull/455), [#456](https://github.com/geins-io/geins-studio/pull/456), [#458](https://github.com/geins-io/geins-studio/pull/458), [#459](https://github.com/geins-io/geins-studio/pull/459), [#462](https://github.com/geins-io/geins-studio/pull/462), [#464](https://github.com/geins-io/geins-studio/pull/464), [#475](https://github.com/geins-io/geins-studio/pull/475), [#476](https://github.com/geins-io/geins-studio/pull/476), [#478](https://github.com/geins-io/geins-studio/pull/478), [#479](https://github.com/geins-io/geins-studio/pull/479), [#483](https://github.com/geins-io/geins-studio/pull/483), [#494](https://github.com/geins-io/geins-studio/pull/494))
- Pricing — price lists maintained by an ERP are locked on the price list page, with an option to edit or delete one anyway ([#457](https://github.com/geins-io/geins-studio/pull/457), [#484](https://github.com/geins-io/geins-studio/pull/484), [#494](https://github.com/geins-io/geins-studio/pull/494))
- Pricing — preview a new price list before it's saved ([#470](https://github.com/geins-io/geins-studio/pull/470))
- Pricing — discount and margin are disabled until a pricing base is set, and the fields a preview recalculates show a loader ([#500](https://github.com/geins-io/geins-studio/pull/500))
- Channels — Host Grotesk is available as a storefront font ([#492](https://github.com/geins-io/geins-studio/pull/492))

### 🐛 Bug Fixes

- Sign-in — sessions stay alive through temporary refresh and network errors, and tabs no longer sign each other out. A token the API rejects is refreshed once, and you're signed out cleanly only if that fails ([#485](https://github.com/geins-io/geins-studio/pull/485), [#487](https://github.com/geins-io/geins-studio/pull/487), [#495](https://github.com/geins-io/geins-studio/pull/495), [#502](https://github.com/geins-io/geins-studio/pull/502))
- Security — tokens are no longer shared between browser tabs, the login redirect only leads to Studio pages, requests to the API carry only the headers it needs, and Studio sends security headers ([#485](https://github.com/geins-io/geins-studio/pull/485), [#486](https://github.com/geins-io/geins-studio/pull/486), [#488](https://github.com/geins-io/geins-studio/pull/488), [#491](https://github.com/geins-io/geins-studio/pull/491))
- Pricing — "Apply and overwrite" is no longer undone by the next price edit ([#473](https://github.com/geins-io/geins-studio/pull/473))
- Channels — order confirmations accept several BCC addresses, and resetting the storefront schema resets its settings too ([#468](https://github.com/geins-io/geins-studio/pull/468), [#474](https://github.com/geins-io/geins-studio/pull/474))
- Orders — a failed order query no longer fills the error toast with a raw server error page ([#466](https://github.com/geins-io/geins-studio/pull/466))
- Workflows — condition edges without a label show as unrouted ([#467](https://github.com/geins-io/geins-studio/pull/467))

### 🏡 Chore

- Nuxt upgraded to 4.6.3 ([#489](https://github.com/geins-io/geins-studio/pull/489))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.6.2 - 2026-10-30

### 🐛 Bug Fixes

- Security — server logs no longer include request payloads or authentication tokens ([#480](https://github.com/geins-io/geins-studio/pull/480))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.6.1 - 2026-10-23

### 🐛 Bug Fixes

- Assets library — the detail panel no longer shows the previously opened asset's description and alt text (saving could write them onto the wrong asset) ([#448](https://github.com/geins-io/geins-studio/pull/448))
- Assets library — saving an asset on the Vercel-hosted Studio no longer fails with a false "changed elsewhere" (412) error ([#445](https://github.com/geins-io/geins-studio/pull/445))
- Assets library — saves confirm with a toast and close the panel right away; trash and restore no longer wait for the list to reload ([#447](https://github.com/geins-io/geins-studio/pull/447))
- Assets library — filtering by content language now narrows the results ([#443](https://github.com/geins-io/geins-studio/pull/443))
- Assets library — after a quick upload, the library opens the folder the files went into ([#444](https://github.com/geins-io/geins-studio/pull/444))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.6.0 - 2026-10-20

### 🚀 Enhancements

- **Assets library** — new section for images and files on the Geins.Media API: browse in grid or list with a folder tree, search, filters and sorting; edit details, alt texts, tags and channels; upload via quick upload or a bulk wizard with auto-linking to products; bulk actions, trash, background jobs and storage usage; plus an asset picker other pages can open ([#441](https://github.com/geins-io/geins-studio/pull/441))
- Orchestrator — execution and step errors shown on the execution page, step list, workflow editor and executions list ([#425](https://github.com/geins-io/geins-studio/pull/425))
- Server-side lists — paging, sorting, search and a filter toolbar synced to the URL, with selection kept across pages ([#389](https://github.com/geins-io/geins-studio/pull/389))
- Slide-in edit panels with stacking and a global translation panel ([#295](https://github.com/geins-io/geins-studio/pull/295))

### 🐛 Bug Fixes

- Token refresh no longer resets the account and products stores ([#420](https://github.com/geins-io/geins-studio/pull/420))
- Default UI language follows the account's channel default instead of English ([#337](https://github.com/geins-io/geins-studio/pull/337))
- Dev-only pages excluded from production builds unless `INCLUDE_DEV_PAGES=true` ([#382](https://github.com/geins-io/geins-studio/pull/382))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))
- 🧙‍♂️mandery ([@jmandery](https://github.com/jmandery))

## v0.5.1 - 2026-09-29

### 🐛 Bug Fixes

- **Channels** — applying an edited storefront schema no longer wipes saved settings. A new apply dialog offers "Apply only changes" (default: only new or changed fields are affected, settings without a field are kept unless you remove them) or "Apply and reset defaults" ([#386](https://github.com/geins-io/geins-studio/pull/386))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.5.0 - 2026-07-02

### 🚀 Enhancements

- **Orchestrator** — new visual workflow automation: build, run & monitor workflows with a Blockly-based editor, integration kits & Settings › Orchestrator config ([#254](https://github.com/geins-io/geins-studio/pull/254))
- Nuxt 4.4 upgrade — async-data & runtime fixes ([#271](https://github.com/geins-io/geins-studio/pull/271))
- App version meta tag & build info

### 🐛 Bug Fixes

- Address false unsaved-changes + optional name/email fields ([#267](https://github.com/geins-io/geins-studio/pull/267))
- Stable sidebar logo across collapse + white-label sizing ([#266](https://github.com/geins-io/geins-studio/pull/266))
- Restore SelectorQuickAdd width on company price lists, strip cache-busting query string from image file names, logo sizing fixes
- Deploy — inline Bicep parameters, stop Bicep updating production container directly, `NUXT_PUBLIC_BASE_URL` runtime override

### 🔄 Refactor

- Entity registry as the single source of truth — endpoints, routes & i18n keys declared once; composables take the registry entry; orchestrator repo aligned ([#277](https://github.com/geins-io/geins-studio/pull/277), [#278](https://github.com/geins-io/geins-studio/pull/278), [#285](https://github.com/geins-io/geins-studio/pull/285))
- Entity URLs restructured — pluralized paths, dropped `/list`, registry-keyed list-column links ([#279](https://github.com/geins-io/geins-studio/pull/279), [#280](https://github.com/geins-io/geins-studio/pull/280))
- Renamed `entityName` → `entityKey` across code & docs ([#286](https://github.com/geins-io/geins-studio/pull/286))
- Consolidated API error toasts onto one global handler ([#284](https://github.com/geins-io/geins-studio/pull/284))
- Prettier formatting baseline + automated enforcement ([#257](https://github.com/geins-io/geins-studio/pull/257))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))
- Kristian Arvidsson ([@arvidsson-geins](https://github.com/arvidsson-geins))

## v0.4.2 - 2026-06-02

### 🚀 Enhancements

- Domain-based branding — Geins Studio / Litium Studio ([#247](https://github.com/geins-io/geins-studio/pull/247))
- Price list — add identifier field, show API error titles in toasts ([#251](https://github.com/geins-io/geins-studio/pull/251))
- Storefront — update default settings & widen payment logo type ([#235](https://github.com/geins-io/geins-studio/pull/235))
- Channels — WCAG AA contrast warning + storefront schema polish ([#233](https://github.com/geins-io/geins-studio/pull/233))
- Azure infrastructure, Dockerfile, deploy workflow & `/api/health` endpoint

### 🐛 Bug Fixes

- Restore combobox tab order and selection focus return ([#252](https://github.com/geins-io/geins-studio/pull/252))
- Suppress Mails tab error dot on initial load ([#250](https://github.com/geins-io/geins-studio/pull/250))
- Fix required field rules on company form ([#249](https://github.com/geins-io/geins-studio/pull/249))
- Image remove, channel name race, account sort & active counts ([#245](https://github.com/geins-io/geins-studio/pull/245))
- Allow clearing expiration date ([#244](https://github.com/geins-io/geins-studio/pull/244))
- Missing payment icons & JSON schema fallback ([#234](https://github.com/geins-io/geins-studio/pull/234))
- Align GHCR registry auth and secret names for deployment

### 🔄 Refactor

- Component naming + folder structure cleanup ([#232](https://github.com/geins-io/geins-studio/pull/232))

### 📖 Documentation

- Component documentation phases 1–4 ([#224](https://github.com/geins-io/geins-studio/pull/224), [#227](https://github.com/geins-io/geins-studio/pull/227), [#228](https://github.com/geins-io/geins-studio/pull/228), [#230](https://github.com/geins-io/geins-studio/pull/230))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.4.1 - 2026-05-07

### 🐛 Bug Fixes

- Fixed potential mismatch between channel and market on quotation creation

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.4.0 - 2026-04-29

This release introduces full Channel entity management (Self-Service for Channels) and major architectural upgrades across documentation and governance.

### 🚀 Enhancements

- Channels — list page, edit page, and navigation ([#193](https://github.com/geins-io/geins-studio/pull/193), [#194](https://github.com/geins-io/geins-studio/pull/194), [#196](https://github.com/geins-io/geins-studio/pull/196))
- Channels — General tab with default & additional languages ([#210](https://github.com/geins-io/geins-studio/pull/210))
- Channels — Markets tab with default market and inline active toggle ([#211](https://github.com/geins-io/geins-studio/pull/211), [#217](https://github.com/geins-io/geins-studio/pull/217))
- Channels — Mails tab with content overrides, layout & live preview ([#214](https://github.com/geins-io/geins-studio/pull/214), [#216](https://github.com/geins-io/geins-studio/pull/216))
- Channels — Storefront Settings with JSON schema editor, default schema, SEO & Contact tabs ([#208](https://github.com/geins-io/geins-studio/pull/208), [#218](https://github.com/geins-io/geins-studio/pull/218))

### 🐛 Bug Fixes

- Account and AuthAccounts types updated to match current API shape ([#209](https://github.com/geins-io/geins-studio/pull/209))

### 🔄 Refactor

- Rename Channel fields displayName → name, name → identifier ([#202](https://github.com/geins-io/geins-studio/pull/202))

### 📖 Documentation

- Consolidate documentation hierarchy — ARCHITECTURE.md, APP.md, DOMAIN.md ([#178](https://github.com/geins-io/geins-studio/pull/178), [#179](https://github.com/geins-io/geins-studio/pull/179), [#181](https://github.com/geins-io/geins-studio/pull/181))
- Add forms guide for entity pages

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.3.2 - 2026-04-02

### 🐛 Bug Fixes

- Status badge always showing inactive regardless of entity live status

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.3.1 - 2026-03-16

### 🚀 Enhancements

- Extend quotation with new expiry date ([#166](https://github.com/geins-io/geins-studio/pull/166))
- Improved quotation changelog display ([#169](https://github.com/geins-io/geins-studio/pull/169))
- Action-specific toast messages for quotation status updates ([#171](https://github.com/geins-io/geins-studio/pull/171))

### 🐛 Bug Fixes

- Auto-save quotation items when pricelist prices have drifted ([#167](https://github.com/geins-io/geins-studio/pull/167))
- No changelog shown in draft mode ([#165](https://github.com/geins-io/geins-studio/pull/165))
- Sidebar overflow ([#164](https://github.com/geins-io/geins-studio/pull/164))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.3.0 - 2026-03-11

This release introduces the full quotation lifecycle and major infrastructure upgrades.

### 🚀 Enhancements

- Quotation create & edit ([#132](https://github.com/geins-io/geins-studio/pull/132))
- Quotation sent mode ([#133](https://github.com/geins-io/geins-studio/pull/133))
- Quotation communications ([#137](https://github.com/geins-io/geins-studio/pull/137))
- Better error states for list page grids with inline retry ([#156](https://github.com/geins-io/geins-studio/pull/156))
- Dynamic browser tab titles derived from breadcrumb trail ([#158](https://github.com/geins-io/geins-studio/pull/158))

### 🐛 Bug Fixes

- Blur instead of submit on Enter in editable table cells ([#153](https://github.com/geins-io/geins-studio/pull/153))
- ComboboxList inline positioning inside Sheet ([#123](https://github.com/geins-io/geins-studio/pull/123))

### 🔄 Refactor

- Migrate to Nuxt 4 and Node 24+ ([#122](https://github.com/geins-io/geins-studio/pull/122))

### 🏡 Chore

- Upgrade Node and migrate from Yarn to pnpm ([#124](https://github.com/geins-io/geins-studio/pull/124))
- Repository pruning — remove dead code, unused deps & stale config ([#125](https://github.com/geins-io/geins-studio/pull/125))
- Agent operability — tooling, conventions & documentation ([#126](https://github.com/geins-io/geins-studio/pull/126))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.2.0 - 2026-01-14

This is a major release with significant refactoring and new features ([#120](https://github.com/geins-io/geins-studio/pull/120)).

### 🚀 Enhancements

- Expanding grids + SKU in selector panel ([#117](https://github.com/geins-io/geins-studio/pull/117))
- Added missing language keys ([#114](https://github.com/geins-io/geins-studio/pull/114))
- New login design ([#113](https://github.com/geins-io/geins-studio/pull/113))
- Added Swedish (sv) locale with complete translations

### 🔄 Refactor

- Renamed "Account" to "Company" throughout the application ([#118](https://github.com/geins-io/geins-studio/pull/118))
- Removed and renamed wholesale scope ([#115](https://github.com/geins-io/geins-studio/pull/115))

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.1.5 - 2025-12-17

### 🚀 Enhancements

- Ability to assign price list to buyer ([#108](https://github.com/geins-io/geins-studio/pull/108))
- Account picker + always using channel display name ([#109](https://github.com/geins-io/geins-studio/pull/109))
- Improved error pages ([#110](https://github.com/geins-io/geins-studio/pull/110))
- Adjusted dark mode colors ([#111](https://github.com/geins-io/geins-studio/pull/111))

### 🐛 Bug Fixes

- Fixed maximum height for auth account list

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.1.4 - 2025-12-04

### 🚀 Enhancements

- User profile management ([#104](https://github.com/geins-io/geins-studio/pull/104))
- Updated navigation structure with improved breadcrumbs ([#104](https://github.com/geins-io/geins-studio/pull/104))
- Authentication accounts from user endpoint ([#105](https://github.com/geins-io/geins-studio/pull/105))
- Search functionality in all grids ([#106](https://github.com/geins-io/geins-studio/pull/106))
- Empty states for grids ([#106](https://github.com/geins-io/geins-studio/pull/106))
- Password requirements validation

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.1.3 - 2025-11-25

### 🐛 Bug Fixes

- Fixed error when saving account because of API update

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.1.2 - 2025-11-11

### 🔄 Refactor

- Standardized naming conventions for price lists and volume pricing ([#100](https://github.com/geins-io/geins-studio/pull/100))

### 🐛 Bug Fixes

- Price mode change confirmation shown when it should

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.1.1 - 2025-10-22

### 🚀 Enhancements

- Orders grid for start page and Wholesale Accounts ([#96](https://github.com/geins-io/geins-studio/pull/96))

### 📚 Docs

- Updated Developer Docs with all missing features ([#97](https://github.com/geins-io/geins-studio/pull/97))
- Added missing JSDoc comments to composables ([#97](https://github.com/geins-io/geins-studio/pull/97))

### 🔄 Refactor

- Split price list edit to composables
- `useColumns` - options and types naming

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))

## v0.1.0 - 2025-10-01

This release introduces wholesale accounts and price lists ([#95](https://github.com/geins-io/geins-studio/pull/95)).

### 🚀 Enhancements

- Syncing auth state across tabs ([#51](https://github.com/geins-io/geins-studio/pull/51))
- Product selector with advanced filtering ([#52](https://github.com/geins-io/geins-studio/pull/52))
- Wholesale Accounts ([#53](https://github.com/geins-io/geins-studio/pull/53))
- Repository pattern for entities with CRUD operations
- Wholesale Price Lists ([#54](https://github.com/geins-io/geins-studio/pull/54))
- Global price list rules ([#70](https://github.com/geins-io/geins-studio/pull/70))
- Vercel analytics + insights ([#72](https://github.com/geins-io/geins-studio/pull/72))
- Account orders tab + start page ([#84](https://github.com/geins-io/geins-studio/pull/84))
- UI responsive design ([#93](https://github.com/geins-io/geins-studio/pull/93))

### 🏡 Chore

- Upgrade to latest Nuxt and dependencies ([#55](https://github.com/geins-io/geins-studio/pull/55))
- Upgrade shadcn components ([#56](https://github.com/geins-io/geins-studio/pull/56))

### 🔄 Refactor

- Geins API repository composable

### ❤️ Contributors

- Olivia Axelsson ([@olivia-geins](https://github.com/olivia-geins))
