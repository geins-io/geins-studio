<!-- CLAUDE.md: conventions + pointers. Skills: .agents/skills/. Update here first, then skills. -->

## Skills Index

Skills are project files at `.agents/skills/{name}/SKILL.md`. **To use one, READ its `SKILL.md` by path (Read tool) and follow it — do NOT rely on the Skill tool.** These repo skills are committed files, so every checkout and worktree has them — but they usually **don't appear in the installed skill list**, and some names collide with marketplace plugins (e.g. a generic `linear` skill). A missing entry in the skill list does NOT mean the skill is missing, and a similarly named marketplace skill is NOT a substitute: open `<repo root>/.agents/skills/{name}/SKILL.md` with Read (absolute path from the current checkout/worktree root). **Mandatory to load** for Linear/issue/PR work → `.agents/skills/geins-linear/SKILL.md`, and for feature planning → `.agents/skills/geins-linear-planning/SKILL.md`.

- Dev loop: `geins-dev-loop` | CI preflight: `geins-ci-preflight`
- Add entity: `geins-add-entity` | Entity edit page: `geins-entity-edit-page`
- i18n: `geins-i18n-update` | API repos: `geins-api-repository`
- UI components: `geins-ui-components` | Tables: `geins-table-patterns` | List pages: `geins-list-page`
- Linear issue lifecycle: `geins-linear` | Linear project/milestone planning: `geins-linear-planning` | Implementation plan: `implementation-plan`
- Learning loop: `geins-learning-loop` | Release (next → main) + hotfix (from main): `geins-release`
- Sync domain docs: `sync-domain` | Verify docs: `verify-docs`

## Token Efficiency Rules

- Prefer referencing docs/code paths over repeating content. Read narrowly — only the files/sections needed.
- Keep outputs diff-shaped: intended changes + file paths. Batch related edits together.
- Ask clarifying questions before large reads or broad changes. Ask before pulling broad context.

## Hard Blocks — What Must NEVER Happen

- NEVER add `_id: string` or `_type: string` directly to any interface — use `ResponseEntity<Base>` or extend `EntityBase`. Applies to all response types including sub-entities and auxiliary types
- NEVER `console.log` — use `useGeinsLog('scope')` | NEVER create shadcn-vue manually — use CLI
- NEVER import auto-imported composables/utils/components (ESLint blocks value imports from `@/utils`/`@/composables`; `import type` is fine) | NEVER custom unsaved-changes tracking
- NEVER inline template literals for names — use `fullName()` | NEVER cast `entityDataUpdate` to response type
- NEVER build a new UI component or one-off UI without the user's yes. One-off: a component, panel, list, menu or column set that only one page or panel uses, or a changed copy of a shared component. **Stop before writing it, even when the prototype shows it**, and ask with the closest shared component, what it lacks, and your recommendation (use as is / extend it / new shared component / one-off). Putting shared components together in a page's card needs no stop, nor does a part the issue already records a decision for. Runbook: `geins-ui-components` → "Reuse first"
- NEVER hand-write a table's whole column set — `getColumns()` (`useColumns`) builds it, and only the special column is added or overridden on top (ESLint catches the common form). Ref: `geins-table-patterns` → "Building columns with useColumns"
- NEVER use `as unknown as` type casts — reshape data to fit the target type instead (e.g. `.map(x => x._id)` to get `string[]`)
- NEVER spread `entityDataUpdate` in `prepareUpdateData` | NEVER modify `ui/table/` primitives for modes
- NEVER omit `<DialogUnsavedChanges>` from entity edit page templates — without it the route guard silently blocks all navigation with no user feedback (stuck page, no error, no dialog)
- NEVER wrap a `<Button>` (or other interactive element) inside `<NuxtLink>`/`<a>` — renders invalid `<a><button>`. Use `<Button as-child><NuxtLink …>…</NuxtLink></Button>` (single `<a>` with button styling). For icon-only link buttons use a `Tooltip` (`TooltipProvider :delay-duration="100"` → `Tooltip`/`TooltipTrigger as-child`/`TooltipContent`), never the `title` attr. Ref: [orchestrator/index.vue](app/pages/orchestrator/index.vue) card actions
- NEVER hardcode user-facing text in templates/components/scripts (incl. `title=`/`placeholder=`/toast strings) — every label, button, heading, placeholder, tooltip, toast, dialog, and message MUST be an i18n key resolved via `$t`/`t` and added to BOTH `en.json` and `sv.json`. Only dynamic API/data values render raw. Reuse existing keys (e.g. `$t('workflow', 2)`) before adding new ones — see [feedback_i18n_no_duplicate_keys]
- NEVER use Title Case for UI copy — write **sentence case**: capitalize only the first word and proper nouns. Applies to every i18n value AND any inline UI string: labels, buttons, headings, menu/nav items, placeholders, tooltips, empty states, toasts. e.g. `Total workflows` not `Total Workflows`; `Integration kits` not `Integration Kits`; `New workflow` not `New Workflow`. Pluralized entity keys keep their case (`Workflow | Workflows`)
- NEVER pass an already-translated string as `entityKey` to an entity-action key. Entity keys (`add_entity`, `no_entity`, `select_entity`, `no_entity_found`, `all_entity`, …) interpolate via `@.lower:{entityKey}`, so `entityKey` MUST be the raw key name and the **pluralizer goes last**: `t('no_entity', { entityKey: 'input' }, 2)` → "No inputs", `t('add_entity', { entityKey: 'group' })` → "Add group". NEVER `t('no_entity', { entityKey: t('input', 2) })` — the link can't resolve a pre-translated value and it double-translates. **The message side is the other half of the same rule:** any value that takes `{entityKey}` MUST carry the modifier itself — `@.lower:` mid-sentence, `@.capitalize:`/`@:` sentence-initial. A bare `{entityKey}` leaves the caller no choice but to pass `$t(key)` (the violation above) and renders the entity's own capitalization mid-sentence ("delete this Price list"). The outer count drives the linked plural form (verified: `…,2` → "Inputs"), so omit the count for singular. **Prefer these entity-based keys over bespoke per-entity strings** to keep the locale files small — reuse `add_entity`/`no_entity`/etc. before adding a new key
- NEVER `git push --force` to `main`/`next` — sole exception: the post-release reset of `next` to `main` with `--force-with-lease`, run as step 7 of `geins-release`
- NEVER commit `.env`, credentials, or secret files

## Workflow Rules

These MUST be followed for every task.

For the full runbook, read `.agents/skills/geins-linear/SKILL.md` (issue lifecycle) — the rules below are the always-on non-negotiables that must hold even if that file isn't read.

**Before writing code**: (1) Set the Linear issue to "In Progress" **and assign it to `me`** (`assignee: "me"`). (2) Branch from `origin/next` after `git fetch` (`git switch -c feat/… origin/next`). NEVER branch from the checkout's current HEAD: a worktree may start on `main`. Name it `feat/{issue}-{desc}` or `fix/{issue}-{desc}` — auto-pick `feat` vs `fix`, NEVER ask about branching and NEVER surface Linear's suggested `gitBranchName`. Only ask if `feat`-vs-`fix` is genuinely ambiguous. A `Context group:` shares one branch (`feat/{first-issue}-{group}`), one commit per issue, one PR — `geins-linear` §4a. (3) Verify issue has enough codebase-specific guidance. (4) Read issue body against this file + matching skill. (5) Open the prototype the issue/project references (`studio-prototypes`) before coding. It decides content, flow, states and copy; Studio's shared components decide how each part looks and works, and win where the two differ — list those differences for the user. (6) Read `.agents/skills/implementation-plan/SKILL.md` and produce a plan before coding, with every UI part marked existing / extend / new.

**While writing code**: (7) Follow all patterns in this file; document why if you break one. (8) Consider performance. (9) **Docs travel with the code** — a new/changed component or composable gets its VitePress page updated + registered in `docs/.vitepress/config.mts` in the SAME PR (not deferred).

**Committing & merging** — **NEVER commit or push without explicit user approval**; present a diff-shaped summary and wait for a clear "yes". (10) Preflight green: `pnpm lint:check && pnpm typecheck && pnpm test:changed` (+ `pnpm build` for i18n/template changes, + `pnpm docs:build` when `docs/**` changed — VitePress fails on dead links). Run it once, before asking to commit — there is no pre-push hook, so the push doesn't repeat it. The full suite + build + docs build run in CI. Then (unless trivial) run the `reviewer` subagent ([.claude/agents/reviewer.md](.claude/agents/reviewer.md)) — brief it with the issue + diff base only, never your reasoning — and triage every finding (fix, or skip with a reason) before presenting; the triage table goes in the summary and PR body (`geins-linear` §3a). (11) On approval: Conventional Commit ending with the `Co-Authored-By` trailer → push → `gh pr create --base next` → (`@claude review` only if the user asks: wait without polling, triage the same way) → `gh pr merge --squash --auto` (group PRs: `--rebase --auto`) — CI gates the merge, never merge around a red or pending check → once merged, `git checkout next && git pull --ff-only`. NEVER `git push --force` to `main`/`next` (release reset excepted — see Hard Blocks). (12) Once merged, set the issue(s) → **Ready for QA testing**. Released = Done: the release moves them (`geins-release` §9), not QA, and never straight from a merge. (13) **Always finish by naming the next Linear issue** (milestone order, not blocked, context groups respected) and whether it belongs in this context or a fresh one.

**Parallel worktrees** (when asked what can run alongside current work): follow `geins-linear` §7 — pick issues by file/dependency overlap with in-flight work, one self-contained chip per issue or context group (absolute skill paths in its worktree, copy `.env`, distinct dev port, merge one at a time after syncing `next`), and clean up merged worktrees + local branches when asked.

**Keep shared knowledge current** (ongoing, not gated on any phrase): update `/docs` when patterns/architecture change; add durable, repo-relevant learnings to CLAUDE.md — keep it lean (dedup, group, prune stale guidance), it's the team's shared memory.

---

# Geins Studio

Admin interface for Geins Commerce Backend. **Client-side SPA** (`ssr: false`) that communicates with Geins Management API through a Nitro server proxy.

## Stack

- **Framework**: Nuxt 4 + Vue 3 (Composition API, `<script setup>`)
- **Language**: TypeScript
- **Forms**: VeeValidate + Zod schemas (`toTypedSchema`)
- **Styling**: Tailwind CSS 4 with CSS custom properties theming
- **UI Components**: shadcn-vue (`app/components/ui/`) — install via `npx shadcn-vue@latest add`, never create manually
- **Icons**: Lucide (auto-imported via `nuxt-lucide-icons`). Dynamic name→component resolution: `useLucideIcon()` (uses `@lucide/vue` v1). Never use `resolveComponent('Lucide...')` — tree-shaking removes unresolved icons.
- **i18n**: `@nuxtjs/i18n` — always update both `en.json` and `sv.json`. No hardcoded UI strings; **sentence case** for all values (see Hard Blocks). Entity action keys: `save_entity`, `delete_entity`, `send_entity`, etc. use `@.lower:{entityKey}` interpolation.
- **State**: Pinia stores in `app/stores/`
- **Tables**: TanStack Table (`@tanstack/vue-table`)

## Commands

```bash
pnpm dev              # Dev server at localhost:3000
pnpm build:profile    # Build with Nuxt profile output for perf analysis
pnpm lint             # ESLint with auto-fix
pnpm lint:check       # ESLint read-only (CI-safe)
pnpm typecheck        # Nuxi typecheck
pnpm test --run       # Vitest single run (CI-safe)
pnpm test:changed     # Only tests affected by the branch (local preflight)
```

External tools: GitHub → `gh`; Vercel → `vercel` CLI (`vercel ls <project> --prod`, `vercel inspect <url> --logs`, `vercel logs <url>`), not the Vercel MCP — trim output with `--json`/`jq`/`tail`. Linear stays on MCP.

## Project Structure

```
app/
├── pages/              # File-based routing
├── components/
│   ├── ui/             # shadcn-vue primitives (CLI-installed)
│   └── {domain}/       # Domain components (company/, price-list/, table/, etc.)
├── composables/        # Auto-imported composables (use*.ts)
├── stores/             # Pinia stores (account, user, products, breadcrumbs)
├── plugins/            # App initialization (geins-api, auth-state, etc.)
├── utils/repositories/ # API repository factories (stateless fetch wrappers)
└── lib/                # Pure logic (navigation.ts)

shared/types/           # All TypeScript interfaces (import via #shared/types)
shared/utils/           # Shared utilities (log.ts, deployment.ts, api-query.ts)
server/api/             # Nitro proxy + auth routes
i18n/locales/           # en.json, sv.json
```

## Path Aliases

| Alias           | Maps To            |
| --------------- | ------------------ |
| `#shared/types` | `shared/types/`    |
| `#shared/utils` | `shared/utils/`    |
| `@/components`  | `app/components/`  |
| `@/composables` | `app/composables/` |
| `@/utils`       | `app/utils/index`  |

## Code Conventions

- **Logging**: `useGeinsLog('scope')` — never `console.log` (ESLint enforces)
- **Comments**: Comment only the non-obvious **why** — gotchas, external/runtime behavior not visible in the file (e.g. framework internals in `node_modules`), workarounds, race conditions. NEVER narrate the **what** of self-evident code (`// clone the query`, `// wait for next tick`). NEVER put issue references in comments (`STU-xxx`, ticket links) — git blame/PR history covers traceability; they bloat and rot. Keep to ~2 lines unless a gotcha genuinely needs more. Match this over the surrounding density if the existing code is more verbose.
- **Composables**: File `use{Name}.ts`, export named function, return type ending in `ReturnType`
- **Props**: `defineProps<{}>()` with `withDefaults()` | **Stores**: `storeToRefs(store)` for reactive state
- **Imports**: Nuxt auto-imports composables/utils/components. Types: `import type { X } from '#shared/types'`
- **Forms**: `<FormField v-slot="{ componentField }">` pattern. `useEntityEdit` handles unsaved-changes. Disabled/read-only fields should still use `FormField`/`FormItem`/`FormLabel`/`FormControl` for visual consistency — omit `v-slot="{ componentField }"` and bind `:model-value` directly on the input.
- **Data fetching**: Page/entity reads use `useAsyncData(key, () => repo.x())` with explicit stable keys. Mutations stay imperative (`await repo.update(...)`) and must invalidate related reads via `refresh()` / `refreshNuxtData(key)`. Put shared reference data in Pinia stores. Avoid raw `useFetch(url)` where a repository exists, and never wrap mutations in `useAsyncData`.
- **404 & fetch errors (entity pages)**: EVERY entity detail/edit page MUST route its `useAsyncData` result through `usePageError().handleFetchResult(error.value, data.value)` in `onMounted` — this throws a fatal Nuxt error via `createError()` so a missing/invalid ID renders the standard 404 error boundary. NEVER silently render with `null` data and NEVER hand-roll an inline error `<div>`. Handle 404s and fetch errors the SAME way across all entity pages. Refs: [usePageError.ts](app/composables/usePageError.ts), [pricing/price-lists/[id].vue](app/pages/pricing/price-lists/[id].vue), [orders/quotations/[id].vue](app/pages/orders/quotations/[id].vue).
- **Sidebar summary entity ID**: Always use `entityId.value` (from `useEntityEdit`) for the summary ID row, not `entityDataUpdate.value?._id` which can be `undefined` before data loads.
- **Entity URLs**: Build from the registry helpers in `#shared/utils/entities` — `entityListUrl(key)` (the collection index), `entityNewUrl(key)`, `entityEditUrl(key, id)`, `entityChildPattern(key)` (nav). Pure functions off `ENTITIES[key].route`; NEVER hardcode `/domain/entity/...`. The create segment is the single `NEW_ENTITY_URL_SEGMENT` constant (white-label knob — set `'add'`/`'create'` in one place). `useEntityEdit` exposes `newEntityUrl`/`entityListUrl` for the current entity (derived from its entry), so pages need the helpers mainly on list/index pages + cross-entity links. (There is no `useEntityUrl` composable — removed.)
- **Entity identity**: `useEntityEdit`/`usePageError` take the registry entry `entity: ENTITIES.x` (`#shared/utils/entities`) — the single source; they derive the i18n key (`entityKey`) from `entity.key`. NEVER pass a bare string. For display, use the `entityKey` string returned by `useEntityEdit` (or `ENTITIES.x.key`); for label-only interpolation use raw key literals. Ref: [docs/concepts/entities.md](docs/concepts/entities.md).
- **Full name display**: Use `fullName(entity)` (auto-imported). Never use inline template literals.
- **Date formatting**: Use `useDate()` → `formatDate(value, options?)` for locale-aware dates. Defaults to `dateStyle: 'long'`. For fixed-format log timestamps and compact durations (execution/console UIs), use `formatTimestamp` / `formatDuration` from `#shared/utils/time`.
- **Live clocks & polling**: Use `useLiveClock(active)` for ticking `now` refs and `usePollWhile(active, fn, ms)` for interval polling — never hand-roll `setInterval` in pages. Orchestrator status icons come from `useExecutionStatus()`. See APP.md "Live & Async Primitives". A call that answers `202` and lands later (move, purge, replace) starts a job with `useBackgroundJobs().start()` — the header panel polls it, refreshes data and toasts success on done; never toast success on the `202` or poll it from a page.
- **Loading state resilience**: In list pages, `loading.value = false` must be reached in ALL code paths (error, empty, success). Either place it at the end of `onMounted` outside the watcher (reference pattern), or ensure every early `return` in the watcher also clears loading. Never let an unhandled throw leave the page stuck on skeletons.
- **Empty & error states**: Use the `<Empty>` primitive (`EmptyHeader`/`EmptyMedia`/`EmptyTitle`/`EmptyDescription`/`EmptyContent`) — NEVER hand-roll `Card`+`div` with manual centering. Error states use `EmptyMedia variant="destructive"` + `<ButtonIcon icon="retry" variant="secondary">` in `EmptyContent`; empty states use `EmptyMedia variant="icon"`. `TableView` renders these internally — on non-table list pages (e.g. card-grid pages) supply them yourself and wrap each in `<Card><CardContent class="p-0">` (the `Empty` primitive provides its own padding, so `p-0` avoids double-pad). Ref: [orchestrator/index.vue](app/pages/orchestrator/index.vue), [settings/orchestrator/kits/index.vue](app/pages/settings/orchestrator/kits/index.vue).
- **Vue gotchas**: `<KeepAlive>` expects exactly one child — wrap each tab in its own `<KeepAlive>` with a single `v-if` child (never use `v-else-if` chains inside one `<KeepAlive>`). `<KeepAlive>` cannot contain HTML comments. `v-auto-animate` on icon-swapping `v-if/v-else` causes layout shift — use CSS transitions instead. **VeeValidate `<FormField>` clears its value on unmount** — any path that unmounts a `<FormField>` (Reka UI `TabsContent` tab swap, `v-if` on a conditional/optional field) wipes that field on the form, which can immediately overwrite a value just set by `setFieldValue` and cascade into dependent fields. Symptom: a `:disabled`/value watcher fires correct-then-wrong on the same tick (e.g. `false → true` after a successful write). Fix: keep the field mounted via `force-mount class="data-[state=inactive]:hidden"` (for `TabsContent`) or `keep-value` on the `<FormField>` (for `v-if`). **Never toggle a reka `:open` between a boolean and `undefined`** (e.g. `:open="x ? false : undefined"` to suppress a tooltip): the root's passive v-model then stores `undefined` and `Presence` warns `present … got Undefined` on every re-render. Control it fully instead: `:open="hovered && !x" @update:open="hovered = $event"` ([LayoutBackgroundJobs.vue](app/components/layout/LayoutBackgroundJobs.vue)). **Reseeding a reused form per entity** (a panel's open watcher) needs `form.resetForm({ values }, { force: true })` — without `force`, vee-validate deep-merges onto the previous values, so object/record fields (locale maps) keep the last entity's keys and keys the new values omit survive. `setValues` merges the same way.
- **Page titles**: `usePageTitle()` auto-derives from breadcrumbs. Entity pages get names via `setCurrentTitle`.
- **Navigation items**: Workspace-group items MUST have a `children` array — without it, the sidebar renders a flat button instead of the collapsible parent/child style. Parent and child labels must be distinct (domain ≠ entity, e.g. "Orchestrator" > "Workflows") or breadcrumbs/page title will duplicate. Icon strings are resolved dynamically by `useLucideIcon()` (any PascalCase Lucide icon name works — no manual import map needed). Use `import.meta.dev` to gate dev-only nav items (Vite tree-shakes at build time). For entity items, build `href`/`childPattern` from the registry via `entityListUrl(key)` / `entityChildPattern(key)` / `entityBasePath(key)` (`#shared/utils/entities`) — NEVER hardcode an entity path that already lives in `ENTITIES[key].route`.
- **Button type**: `Button` is `type="button"` by default. Set `type="submit"` on the one button Enter should press (Create, Log in), and `type="button"` on a raw `<button>`: Enter in a field presses the form's first submit button, even a hidden one.
- **Icon + text buttons**: `<ButtonIcon icon="new">` (aliases `new`/`save`/`copy`/`export`/`settings`/`send`/`retry`, or any Lucide name) — NEVER hand-roll `<Button><LucidePlus />…</Button>`: `Button` has no gap, so the icon sits flush against the text. `disabled`/`@click` fall through.
- **Toasts**: `useToast` from `@/components/ui/toast/use-toast` (explicit import). `useEntityEdit` handles CRUD toasts — only add toasts for extra actions (status transitions, copy, etc.).
- **API error toasts**: ONE global owner — `$geinsApi`'s `onRequestError`/`onResponseError` ([geins-api.ts](app/plugins/geins-api.ts)) fire `showGlobalErrorToast` ([useApiErrorToast.ts](app/composables/useApiErrorToast.ts)) once per failed mutation (non-`GET`/`HEAD`, excluding `401`). It surfaces the backend `data.title` + `data.detail` (joined via `composeErrorMessage`) and, when a call passes `errorContext`, a specific `error_{action}_entity` title. NEVER hand-roll a per-call/per-page API-error `catch` toast — let it flow to the global one; attach `errorContext: { action, entity: ENTITIES.x.key }` for a specific title (entity repos do this automatically for create/update/delete). To silence a call (failure shown better inline, or a background fetch), pass `suppressErrorToast: true` in the fetch options — request-scoped, forwarded by every entity factory method (`get`/`list`/`create`/`update`/`delete`) via `RepoFetchOptions`. Reads (GET) and HTTP-200 partial-success responses never auto-toast — handle those in the page. (There is no `withSuppressedErrorToast` wrapper — removed; use the flag.)
- **Conditional headers & Vercel**: NEVER send `If-Match` (or another conditional header) from the browser straight to a Vercel host — its edge evaluates the header against the function's response and answers its own `412` even after a successful write. Pass a plain `If-Match` to `$geinsApi`; it tunnels it as `x-geins-if-match` and the proxy restores it ([proxy-headers.ts](shared/utils/proxy-headers.ts)).
- **No prerendering**: NEVER add `prerender` route rules. Prerendered HTML carries the build's `runtimeConfig.public`, but the Azure image gets `BASE_URL`/`NUXT_PUBLIC_*` at runtime (v0.7.0 shipped `localhost` forgot-password links that way). `curl <host>/<route> | grep baseUrl` on both hosts checks it.
- **CSP is enforced in prod, absent in dev**: the browser loads only what [security-headers.ts](shared/utils/security-headers.ts) allows, but `pnpm dev` sends no CSP — a new external host for `fetch`/XHR, an iframe, a script, a stylesheet or a font works locally and is blocked in production. Add it to the constants there in the same PR. NEVER `'unsafe-eval'` or an unhashed inline script. Images may come from any `https:` host. Ref: [security-headers.md](docs/concepts/security-headers.md).
- **What to test**: Tests pay off as a regression net for _later_ changes — write them for pure logic, every bug fix (regression test), and tricky state; skip ones that only restate templates/wiring ([testing.md](docs/guides/testing.md) → "What to test"). A failing test you didn't change for this task is a possible regression: stop and report it, NEVER rewrite its assertion to make it pass.
- **Test environments**: The default `nuxt` Vitest env boots the full app in a per-file `beforeAll` (slow cold start → `hookTimeout: 60_000` in `vitest.config.ts`). Tests that need no Nuxt runtime (`useRuntimeConfig`/`useGeinsLog`, `mountSuspended`) or DOM MUST start with `// @vitest-environment node`.
- **Scratch dirs & dev watcher**: `.temp/`, `.agents/`, `.mint/`, `.claude/` (incl. Claude Code worktrees in `.claude/worktrees/`) are scratch areas that may contain cloned repos with their own `node_modules`. They are gitignored, but Vite/Nitro do not read `.gitignore`. Any new scratch dir at the repo root MUST be added to `SCRATCH_DIRS` in `nuxt.config.ts` — it feeds the top-level `ignore` and the `isScratchPath` matcher used by `vite.server.watch.ignored` and `nitro.watchOptions.ignored`. Otherwise `pnpm dev` throws `EMFILE: too many open files, watch`. NEVER use `**/<dir>/**` globs there: watcher ignores match absolute paths, so `**/.claude/**` also matches the project itself when it runs from a worktree and kills HMR. Keep them root-anchored.

## API & Repositories

All API calls flow through typed repository factories → `$geinsApi` → Nitro proxy → Geins Management API.

Access via `useGeinsRepository()`: `orderApi.quotation`, `customerApi.company`, `productApi`, `accountApi`.

Factory chain: `entityGetRepo` → `entityListRepo` → `entityBaseRepo` → `entityRepo` (full CRUD). Nitro proxy (`server/api/[...].ts`) adds auth headers and forwards only allowlisted request headers (`UPSTREAM_HEADERS` in [proxy-headers.ts](shared/utils/proxy-headers.ts)) — a new header the backend needs goes on that list or it never arrives; the session cookie never leaves the proxy. No response transformation. The browser never holds a Geins token: the proxy takes `authorization` + `x-account-key` from the sealed session ([authentication.md](docs/concepts/authentication.md)). A state-changing `/api` call needs `x-geins-csrf: 1` from the same origin — `$geinsApi` and `useGeinsAuth` send it; a raw `$fetch`/`fetch` mutation gets `403` from the CSRF guard.

### Repository rules

- **Entity registry is the single source of truth.** Every _domain_ entity (endpoint + repo + route) is declared once in `shared/utils/entities.ts` → `ENTITIES` (the key IS the i18n key; descriptor holds `endpoint` + optional `route`). `EntityKey` is derived from it. Each entry is self-describing — `defineEntities` stamps it with its own `key`, so passing `ENTITIES.x` carries endpoint + route + key. `repo.entity` takes an entity target (`{ endpoint, key? }`), which a registry entry satisfies directly: domain repos do `repo.entity(ENTITIES.key, fetch)` — NEVER re-declare an endpoint literal that already lives in the registry. For a scoped/non-registry endpoint (e.g. company-scoped `buyer`), pass an inline `repo.entity({ endpoint, key: 'buyer' }, fetch)`. Label-only entity-name keys (`name`, `currency`, …) are NOT domain entities — they stay as plain i18n keys (raw string literals at the call site), not the registry; the `entities.test.ts` en↔sv key-parity check guards them. Ref: [docs/concepts/entities.md](docs/concepts/entities.md).
- Use `repo.entity`/`entityRepo` for standard CRUD, `repo.entityBase` for get+list. Don't reimplement what factories provide.
- `PATCH` for updates. Never `PUT` unless endpoint requires it.
- Always pass options through `buildQueryObject(options)`.
- Thin `fetch` wrappers only for non-standard actions. Let errors propagate.
- **Normalize API list responses at the consumer**: Repository return types are aspirational — the Geins Management API may wrap arrays in envelopes (`{ items: [...] }`). Always guard with `Array.isArray()` or a normalizer before calling `.map()` on API data, especially in list pages.

### Type conventions

- Define `{Entity}Base` → `{Entity}Create` (via `CreateEntity`) → `{Entity}Update` (via `UpdateEntity`) → `{Entity}` response (via `ResponseEntity`).
- Response types use the plain entity name (e.g. `Quotation`, not `QuotationResponse`).
- Export every type file from `shared/types/index.ts`.

---

## Further Reading

- **Page patterns, components, tables**: [APP.md](APP.md)
- **Architecture & golden path**: [ARCHITECTURE.md](ARCHITECTURE.md)
- **Domain docs**: [orders](docs/domains/orders.md) | [customers](docs/domains/customers.md) | [products](docs/domains/products.md) | [pricing](docs/domains/pricing.md) | [account-auth](docs/domains/account-auth.md) | [assets](docs/domains/assets.md)

## Decision Log

**2025-01-15: Skills-based agent architecture**
Agent skills live in `.agents/skills/` as self-contained runbooks. CLAUDE.md is the source of truth for conventions; skills reference it for task-specific workflows.

**2025-02-01: `useEntityEdit` as universal entity page composable**
Every entity detail/edit page uses the same composable. Prevents divergence in unsaved-changes tracking, CRUD flows, and navigation patterns across domains.

**2025-02-25: Nested documentation hierarchy (ARCHITECTURE.md → APP.md → DOMAIN.md)**
Clara Philosophy: each altitude is self-contained. Architecture for the 10,000ft view, APP.md for composition/routing, DOMAIN.md for business rules, CLAUDE.md as the AI entry point.

**2026-04-29: Scratch dirs explicitly excluded from Vite/Nitro watchers**
`.temp/` (and other scratch dirs) may contain cloned reference repos with full `node_modules` trees. Vite/chokidar's recursive watch blew past macOS file-descriptor limits with `EMFILE`, even at `ulimit -n 65536`. Fix is config-level, not env-level: ignore patterns in `nuxt.config.ts` (top-level `ignore`, `vite.server.watch.ignored`, `nitro.watchOptions.ignored`). Watchman is not enough — Vite/chokidar does not auto-detect it. **Updated 2026-10-12:** the Vite/Nitro ignores are root-anchored (`isScratchPath` matches only `<rootDir>/<scratch dir>`), not `**/` globs — those match any ancestor dir, so a dev server started in a Claude Code worktree (`<repo>/.claude/worktrees/<name>/`) ignored its own sources (no HMR, stale modules until restart). It's a function, not a string, because Nitro's chokidar 5 treats string matchers as exact paths.
