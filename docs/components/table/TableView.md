# `TableView`

`TableView` is the standard list-page table — a thin Vue wrapper around [TanStack Table](https://tanstack.com/table/latest/docs/introduction) that handles search, sorting, pagination, column visibility, column pinning, row selection, expandable rows, and skeleton loading. Generic over the row type.

## Features

- Four layout modes (`Advanced`, `Simple`, `Minimal`, `Compact`) via the `TableMode` enum
- Client or server data source: sort, page and search in the browser, or let the backend do it (see [Server mode](#server-mode))
- Built-in global search with 300ms debounce and field allowlist
- Column visibility + order persisted per user/route via cookies
- Sticky pinned columns (left + right) with shadow indicators; on a selected row they take the row's tint
- Row selection (single + multi) with `getRowId` keyed on `_id` by default, and per-row locks (see [Locked rows](#locked-rows))
- Expandable rows with auto-expand on search match
- Skeleton rows on the first load (uses [`useSkeleton`](/composables/useSkeleton)); later loads keep the rows and dim them (see [`loading`](#loading))
- Empty states for "no data", "no results matching filter", and "fetch error" with optional retry slot
- Maximize toggle (advanced mode) for full-screen review

## Usage

### Basic Usage

```vue
<script setup lang="ts" generic="T">
import type { ColumnDef } from '@tanstack/vue-table';

const columns: ColumnDef<Quotation>[] = useColumns();
const { data, loading } = await useQuotations();
</script>

<template>
  <TableView
    :columns="columns"
    :data="data"
    entity-key="quotation"
    :loading="loading"
    :searchable-fields="['_id', 'customerName', 'reference']"
  />
</template>
```

### Minimal mode (embedded table)

For tables embedded inside cards or panels — no search, no pagination, no pinning:

```vue
<template>
  <TableView
    :columns="columns"
    :data="data"
    :mode="TableMode.Minimal"
    entity-key="line"
  />
</template>
```

### Compact mode (a list inside a card)

For short lists that sit in a card of their own, like the dashboard's list widgets. No border of its own, no column lines, a small muted header that sticks while the rows scroll, 52px rows with hover, and the outer columns lined up with the card's 20px padding. No search, pagination, sorting or pinning. The table fills its parent's height, so give the parent a height (`min-h-0 flex-1` in a flex column).

```vue
<template>
  <TableView
    :columns="columns"
    :data="rows"
    :mode="TableMode.Compact"
    entity-key="order"
    :loading="pending"
    :error="failed"
    :on-retry="refresh"
  />
</template>
```

### Expandable rows

```vue
<template>
  <TableView
    :columns="columns"
    :data="categories"
    enable-expanding
    :get-sub-rows="(row) => row.children"
    entity-key="category"
  />
</template>
```

### Server mode

With `data-source="server"`, `data` is one page the backend has already sorted, paged and searched. The table doesn't re-sort, re-page or filter the rows. It reads and writes page, sort and search through `v-model`s, so bind them to [`useListQuery`](/composables/useListQuery):

```vue
<script setup lang="ts">
const {
  items,
  total,
  pending,
  error,
  searchInput,
  hasActiveQuery,
  pagination,
  sorting,
  refresh,
  resetFilters,
} = useListQuery<Asset, AssetQueryFilters>({
  key: 'asset-list',
  fetcher: (state, options) => assetApi.query(state, undefined, options),
  defaults: { filters: {} },
});
</script>

<template>
  <TableView
    v-model:pagination="pagination"
    v-model:sorting="sorting"
    v-model:search="searchInput"
    data-source="server"
    entity-key="asset"
    :columns="columns"
    :data="items"
    :row-count="total"
    :loading="pending"
    :filtered="hasActiveQuery"
    :error="!!error"
    :on-retry="refresh"
    @clear-filters="resetFilters"
  />
</template>
```

How server mode differs from client mode:

- **Sorting** is single-column. Clearing a header's sort sets `sorting` to `[]`, which means "the endpoint's default". Only columns the column definitions mark sortable can be sorted. Mark columns the backend can't sort as non-sortable with `useColumns`'s `sortableColumns`. `TableView` knows nothing about backend field names. `initSortingState` is ignored; set the initial sort in `useListQuery`'s `defaults.sort`.
- **Search** writes `search` on every keystroke with no debounce. `useListQuery` owns the debounce. `searchableFields` doesn't apply.
- **Loading** shows skeleton rows only when there are no rows yet, so pass `pending` straight through. Later fetches keep the current page on screen with `aria-busy`, and dim it (`opacity-60`, no pointer events) once the fetch runs past 200 ms ([`useRefetchDim`](/composables/useRefetchDim)).
- **Not supported:** `TableMode.Minimal` (it has no pagination) and expanding rows. Both log a dev warning.

#### Selection in server mode

TanStack's row models only hold the loaded page, so `TableView` keeps the selected rows itself, keyed by `idColumn`. A selection survives page, sort, search and filter changes. The parent decides when to drop it and calls `clearSelection()`.

- `selection` emits **every** selected row across pages, in selection order. A selected id whose row isn't loaded yet (e.g. seeded through `selectedIds`) still counts as selected, and is emitted once a page containing it loads.
- `v-model:selected-ids` gives you the ids only, including rows that aren't loaded. Use it for bulk calls. Setting it from outside selects or deselects, including rows on other pages.
- The header checkbox selects or clears **the current page** only. "Select all N matching" isn't part of the table.
- The footer's "N selected" counts the whole selection. The total is `rowCount`.

```vue
<script setup lang="ts">
const selectedIds = ref<string[]>([]);
const tableView = ref<{ clearSelection: () => void }>();
</script>

<template>
  <TableView
    ref="tableView"
    v-model:selected-ids="selectedIds"
    data-source="server"
    ...
  />
</template>
```

A working example lives at `/dev/server-table` (dev builds only).

## Props

### `columns`

```ts
columns: (ColumnDef < TData, TValue > []);
```

TanStack column definitions. Use [`useColumns`](/composables/useColumns) to compose typed column factories.

### `data`

```ts
data: TData[]
```

Row data. While `loading` is `true`, client mode ignores changes to it: the table shows skeleton rows or the rows from before the load (see [`loading`](#loading)).

### `entityKey`

```ts
entityKey?: string
```

i18n key for the entity. Used in empty states and pagination labels (e.g. "10 quotations selected").

- **Default:** `'row'`

### `idColumn`

```ts
idColumn?: string
```

Field used as the stable row identifier for selection persistence.

- **Default:** `'_id'`

### `pageSize`

```ts
pageSize?: number
```

Page size in client mode. Later changes to the prop are applied too. Ignored in `Minimal` and `Compact` modes (no pagination). In server mode the size comes from the `pagination` model.

- **Default:** `30`

### `keepPage`

```ts
keepPage?: boolean
```

Client mode: stay on the current page when `data` changes, for a table whose rows can be removed. Without it every new `data` array goes back to page 1. More rows than before, a search or a new sort still start from page 1, and a last page that empties steps back one. Read once at setup.

- **Default:** `false`

### `pageSizes`

```ts
pageSizes?: number[]
```

Options in the rows-per-page selector (`Advanced` mode). In server mode, match `useListQuery`'s `pageSizes`.

- **Default:** `[30, 60, 120, 240]`

### `dataSource`

```ts
dataSource?: TableDataSource // 'client' | 'server'
```

`'client'` sorts, pages and searches `data` in the browser. `'server'` treats `data` as a page the backend prepared. See [Server mode](#server-mode). Read once at setup.

- **Default:** `'client'`

### `rowCount`

```ts
rowCount?: number
```

Server mode: the total across all pages (`totalItemCount`). Drives the row counter and the page count.

### `filtered`

```ts
filtered?: boolean
```

Filters outside the table are active. Shows the "no results" empty state (with **Clear search**, which emits `clear-filters`) even when the search is empty.

- **Default:** `false`

### `loading`

```ts
loading?: boolean
```

Skeletons are for the first load; a later load keeps what's on screen, marks it `aria-busy` and dims it once it runs past 200 ms ([`useRefetchDim`](/composables/useRefetchDim)). Pass the raw flag, also when a filter's data is loading.

In client mode the rows that stay are the ones from before `loading` turned on, even if `data` changes meanwhile, so a half-applied filter never shows. They can't be selected until the load is done. Skeletons come back only when there is nothing to keep: the list was empty or had failed. An empty result with `filtered` set stays and dims.

In server mode, skeletons show while `data` is empty (see [Server mode](#server-mode)).

- **Default:** `false`

### `searchableFields`

```ts
searchableFields?: Array<keyof TData>
```

Whitelist of fields the global search input filters against.

- **Default:** `['_id', 'name']`

### `mode`

```ts
mode?: TableMode
```

`TableMode.Advanced` (default — search, column toggle, pinning, maximize), `TableMode.Simple` (search optional, no pinning), `TableMode.Minimal` (no chrome, fully embedded), `TableMode.Compact` (a short list inside a card: small header, compact rows, no paging or sorting).

- **Default:** `TableMode.Advanced`

### `maxHeight`

```ts
maxHeight?: string
```

CSS max-height for the inner scroll container.

### `showSearch`

```ts
showSearch?: boolean
```

Forces the search input on in `Simple` mode. Ignored in `Advanced` (always on) and `Minimal` (always off).

- **Default:** `false`

### `pinnedState`

```ts
pinnedState?: ColumnPinningState | null
```

Initial column pinning. Defaults to pinning `select` left and `actions` right.

Pinned cells get `width`, `min-width` and `max-width` all set to the column's `getSize()`, and their sticky `left`/`right` offsets are summed from those sizes. So a pinned column renders at exactly its declared size: content that's too wide is clipped, not allowed to grow the column. Give every pinned column a `size` that fits its header and cells (as `useColumns` does per column type). Without the min/max, auto table layout shrinks cells with narrow text content and leaves gaps between the sticky columns.

### `selectedIds`

```ts
selectedIds?: string[]
```

Pre-select rows by id. Changing it from outside replaces the selection. In server mode it's also a model (`v-model:selected-ids`): the table emits `update:selectedIds` with every selected id, loaded or not.

### `canSelectRow`

```ts
canSelectRow?: (row: TData) => boolean
```

Locks the rows it returns `false` for (TanStack's `enableRowSelection`). See [Locked rows](#locked-rows).

#### Locked rows

A locked row is one the user can see but not change, e.g. a grant that comes from somewhere else and is changed there.

- Its checkbox shows its selection, disabled. Pass its id in `selectedIds` to show it ticked.
- The header checkbox ignores it: it ticks when every free row on the page is selected, and select all or clear changes only the free rows.
- Nothing in the table changes its selection, `clearSelection()` included (`keepLockedSelection`, `shared/utils/table-selection.ts`). Only `selectedIds` does.
- `selection` still emits it while it's selected, so map the emit back onto the parent's own list rather than replacing it: `applyPickedIds(current, pickableIds, pickedIds)` (same file) changes only the pickable ids and keeps the list's order.
- Keep `data` independent of the selection, or every row on one page (`pageSize`): a new `data` array sends a client-mode table back to page 1 (unless [`keepPage`](#keeppage) is set). The ticks belong in `selectedIds`.
- The header checkbox is disabled when the page has no free row.
- The footer's "X of Y selected" leaves it out of both numbers.
- Server mode: the lock covers loaded rows only, and the footer counts every row.
- Say why it's locked with [`columnLocks`](/composables/useColumns#columnlocks) (`useColumns`): a lock after the name, with the reason on hover. A remove button on a locked row is turned off with a per-row `disabled` in [`addActionsColumn`](/composables/useColumns#addactionscolumn).

```vue
<TableView
  :columns="columns"
  :data="rows"
  :mode="TableMode.Simple"
  :selected-ids="rows.filter((row) => row.checked).map((row) => row._id)"
  :can-select-row="(row) => !row.fromOrganization"
  @selection="onSelection"
/>
```

Ref: [`SalesOrganizationRepDistricts`](/components/sales-organization/SalesOrganizationRepDistricts.md).

### `emptyText` / `emptyDescription`

```ts
emptyText?: string
emptyDescription?: string
```

Override the "no data" empty state copy.

### `emptyFilteredText` / `emptyFilteredDescription`

```ts
emptyFilteredText?: string
emptyFilteredDescription?: string
```

Override the "no results for current filter" empty state copy.

### `emptyIcon`

```ts
emptyIcon?: Component
```

Override the icon shown in the "no data" empty state.

### `showEmptyActions`

```ts
showEmptyActions?: boolean
```

Show the action slot / "clear search" button in empty states.

- **Default:** `true`

### `error`

```ts
error?: boolean
```

Renders the error empty state instead of the normal one.

- **Default:** `false`

### `onRetry`

```ts
onRetry?: () => void
```

When provided alongside `error: true`, shows a Retry button in the error empty state.

### `initVisibilityState`

```ts
initVisibilityState?: VisibilityState
```

Initial column visibility map. In `Advanced` mode the per-user cookie replaces it once saved — and it is saved on the first visit, so changing a default here only reaches users who haven't opened the list yet. Bump [`columnsVersion`](#columnsversion) along with it.

#### Default-hidden columns

A column with `meta.defaultHidden` (one left out of `getColumns`' [`defaultColumns`](/composables/useColumns#defaultcolumns)) starts hidden when the visibility state has no entry for it. That covers a saved cookie from before the field existed, where TanStack would otherwise show the missing column. A saved choice wins: a user who turned the column on keeps it.

### `columnsVersion`

```ts
columnsVersion?: number
```

Versions the column cookies (`geins-cols-v{n}` and `geins-order-v{n}` instead of `geins-cols` and `geins-order`). Bump it when a list's default columns or their order change, so every user's saved column options reset once to the new defaults — their own show/hide and order choices on that list are dropped. Both cookies go together: a saved order holds only the columns visible when it was saved, and TanStack puts any other column last. Ignored outside `Advanced` mode.

```vue
<!-- Ref number became a default column after Name -->
<TableView :init-visibility-state="visibilityState" :columns-version="2" />
```

### `initSortingState`

```ts
initSortingState?: SortingState
```

Client mode: the sort applied once loading finishes, if nothing is sorted yet. Ignored in server mode.

### `enableExpanding`

```ts
enableExpanding?: boolean
```

Enables expandable parent rows. Search auto-expands all parents whose children match.

- **Default:** `false`

### `getSubRows`

```ts
getSubRows?: (row: TData) => TData[] | undefined
```

Required when `enableExpanding` is `true`. Returns the children of a parent row.

### `dimInactiveRows`

```ts
dimInactiveRows?: boolean
```

Renders rows where `row.original.active === false` at 50% opacity. Cells with `meta.skipInactiveDim` opt out.

- **Default:** `false`

### Column highlight (`meta.highlight`)

Not a prop: a column whose `columnDef.meta.highlight` is `true` is tinted from header to last row to draw the eye. Its cells get `bg-background font-semibold`. Its header gets `.table-view__header--highlight` (`main.css`: `bg-background` plus bold header text). The header rule is plain CSS because `.table-view__header` is too, and a utility can't override it — e.g. the list (or company) price in `setupPriceListColumns` and `setupReadOnlyPriceListColumns`. Set it on the column definition; never style `ui/table/` primitives for this.

## Models

Server mode only. Client mode keeps this state internal.

| Model                | Type              | Notes                                            |
| -------------------- | ----------------- | ------------------------------------------------ |
| `v-model:pagination` | `PaginationState` | 0-based `pageIndex` + `pageSize`.                |
| `v-model:sorting`    | `SortingState`    | At most one entry. `[]` is the endpoint default. |
| `v-model:search`     | `string`          | Raw input, not debounced.                        |

## Events

### `clear-filters`

```ts
() => void
```

Emitted by the empty state's **Clear search** button, after the table has cleared its own search. Reset any outside filters here: `useListFilters`' `clearAll` with a filter kit, or `useListQuery`'s `resetFilters` without one.

### `selection`

```ts
(selection: TData[]): TData[]
```

Emitted with the current selection. For expandable tables, only leaf rows (no children) are emitted. In server mode it holds every loaded selected row across pages. See [Selection in server mode](#selection-in-server-mode).

### `update:selectedIds`

```ts
(ids: string[]) => void
```

Server mode only. Every selected id, in selection order, including rows that aren't loaded.

## Exposed

### `clearSelection`

```ts
clearSelection(): void
```

Deselects every row, including rows on other pages in server mode. [Locked rows](#locked-rows) keep their selection. Emits `selection` and, in server mode, `update:selectedIds`. In client mode it does nothing while a reload keeps the rows; clear through `selectedIds` then.

## Slots

### `toolbar`

Extra controls in the search row, between the search input and the column options. Use it for a list's [`ListFilterBar`](/components/list/filter/ListFilterBar). The slot sits beside the search from the `@2xl` container width up and wraps below it on narrower containers. Pages with their own toolbar, such as the asset library, place the bar themselves.

```vue
<TableView
  :filtered="hasActiveQuery"
  @clear-filters="listFilters.clearAll"
  v-bind="tableProps"
>
  <template #toolbar>
    <ListFilterBar :list-filters="listFilters" @open-all="sheetOpen = true" />
  </template>
</TableView>
```

### `empty-actions`

Custom actions rendered in the "no data" empty state (e.g. "Create your first entity"). Hidden when the empty state is filter-driven — the table shows a "Clear search" button instead.

## Dependencies

- [TanStack Table](https://tanstack.com/table/latest/docs/introduction) — core table state engine
- shadcn-vue [`Table`](/components/shadcn-vue), `Empty`, `Input`, [`Button`](/components/button/ButtonIcon)
- [`TableColumnToggle`](/components/table/TableColumnToggle) — column visibility / order sheet
- [`TablePagination`](/components/table/TablePagination) — footer
- [`useSkeleton`](/composables/useSkeleton) — skeleton row factory
