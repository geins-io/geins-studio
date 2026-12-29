---
name: geins-table-patterns
description: "Patterns for building and extending tables in Geins Studio using TanStack Table + TableView. Use this skill whenever working on tables, list pages, column definitions, editable cells, or table actions in geins-studio — even if the user just says 'add a table', 'set up columns', 'make rows editable', or 'add a copy/delete button'. Trigger on: table, columns, list page, TableView, TanStack, minimal mode, editable columns, copy action, table actions, pagination, useColumns, useTable, TableMode, TableCellEditable."
---

# Geins Studio — Table Patterns

Tables in Geins Studio are built with TanStack Table wrapped by `TableView`. Columns come from `useColumns` (`useTable` only builds the initial visibility state). See `APP.md` → "Table Patterns" and `docs/composables/useColumns.md` for the full reference.

## Table modes

`TableMode` (in `shared/types/Table.ts`) controls the visual complexity:

| Mode | Use case | Features |
|------|----------|----------|
| `Advanced` | Full list pages | Pagination, sorting, column toggle, pinning, borders |
| `Simple` | Lightweight nested tables | Reduced chrome |
| `Minimal` | Inline edit-page tables (e.g. quotation items) | No pagination, no sorting, no borders, taller rows |
| `Compact` | A short list inside a card (dashboard list widgets) | No pagination, no sorting, no border or column lines, small muted header, 52px rows with hover; fills its parent's height |

Pass mode via `table.options.meta.mode`. Minimal- and compact-mode styling overrides live in scoped CSS on `.table-view--minimal` / `.table-view--compact` in `TableView.vue` — never modify UI primitives for mode-specific styling.

## Client vs server data source

`dataSource` (`'client'` default | `'server'`) is orthogonal to `mode`.

- **Client** — fetch the whole set, TanStack sorts/pages/searches in the browser. Right for small, bounded sets (settings lists, nested tables, anything the endpoint returns whole).
- **Server** — the set is large/unbounded or the endpoint pages (batch queries). Drive it with `useListQuery` and bind the models:

```vue
<TableView
  v-model:pagination="pagination"
  v-model:sorting="sorting"
  v-model:search="searchInput"
  data-source="server"
  :data="items"
  :row-count="total"
  :loading="pending"
  :filtered="hasActiveQuery"
  @clear-filters="resetFilters"
/>
```

Server-mode rules: mark columns the endpoint can't sort with `sortableColumns: { x: false }` (sort is single-column, `[]` = endpoint default); don't debounce search in the page (`useListQuery` does); pass `pending` straight to `loading` (the table only skeletons while `data` is empty); no `Minimal` mode, no expanding rows. Selection spans pages: bind `v-model:selected-ids` for bulk calls (includes unloaded rows), clear it yourself via the exposed `clearSelection()` — the table never drops it on page/sort/search/filter changes. Reference: `app/pages/dev/server-table.vue`, `docs/components/table/TableView.md#server-mode`.

### Filters (the filter kit)

Filters outside the table's search come from the filter kit, never hand-rolled buttons:

1. Type the list's filter shape (`string[]` multiselect, `ListDateRange` date range) and its `ListFilterDefinition[]` (`label` = i18n key).
2. Server mode: `useListQuery({ route: { filters: listFilterRouteParams(definitions) } })` and map the shape to the adapter in the `fetcher` (`resolveListDateRange` there, at send time). Client mode: a local `ref` + `matchesListFilters`.
3. `const listFilters = useListFilters({ definitions, filters, resetFilters, defaultPinned })`.
4. Template: `<ListFilterBar>` in TableView's `#toolbar` slot (`@open-all` opens `<ListFilterSheet v-model:open>`), `@clear-filters="listFilters.clearAll"`, `:filtered="hasActiveQuery"` (client: `listFilters.totalActive.value > 0`).

Pinned popovers apply live; the sheet stages on `stage()` until "Apply filters". Reference: `app/pages/dev/server-table.vue`, `docs/concepts/list-queries.md#adding-filters-to-a-list`.

## Building columns with useColumns

**`getColumns()` builds every table's columns** — it handles header and cell styles, mode-awareness, and type inference, so all tables stay in line. That goes for small tables in cards and panels too. Never write a whole column set by hand. ESLint catches the common form (an array with two or more hand-written columns); columns made by a helper or `push()` slip past it and are just as wrong. For a column it can't make:

1. Look for a `columnTypes` value first (`docs/composables/useColumns.md` → "Column types"): `tags`, `status`, `link`, `tooltip` and `switch` cover most.
2. A special column → build the rest with `getColumns()`, then override that one's `cell`, or add it with `extendColumns()`.
3. The same special cell in a second table → make it a shared column type with its own `TableCell*`.
4. Rows that load late → pass one sample row to `getColumns()` so the columns don't wait for data.

```ts
const { getColumns } = useColumns<RowType>()

const columns = getColumns(rows, {
  includeColumns: ['name', 'quantity', 'unitPrice', 'status'],
  sortable: false, // set false for Minimal mode
  columnTypes: {
    quantity: 'editable-number',
    unitPrice: 'editable-currency',
    status: 'status',
  },
  columnCellProps: {
    quantity: { onChange: handleQuantityChange, onBlur: handleBlur },
  },
})
```

Column type inference from field names: `date*` → date formatter, `*price*`/`*amount*` → currency, `*image*`/`*img*`/`*thumbnail*` → thumbnail, `channels`, `tags`, and `active`/`status` → status badge. Everything else, `product` included, needs `columnTypes`.

## Editable columns

Use `columnTypes` with `'editable-number'`, `'editable-string'`, `'editable-currency'`, or `'editable-percentage'`. Pass handlers via `columnCellProps`. For fully custom editable columns, render `TableCellEditable<T>` via `h()`:

```ts
import { TableCellEditable } from '#components' // needed in script, unlike in templates

let columns = getColumns(rows, {
  excludeColumns: ['customField'],
})

columns = extendColumns(columns, {
  id: 'customField',
  header: ({ table }) =>
    h('div', { class: getBasicHeaderStyle(table) }, t('custom_field')),
  cell: ({ table, row, column }) =>
    h(TableCellEditable<RowType>, {
      table,
      row,
      column,
      colKey: 'customField',
      type: 'number',
      className: getBasicCellStyle(table),
      onChange: (value, row) => handleChange(value, row.original),
    }),
})
```

## Actions column

Default actions are `edit`, `copy`, `delete`. Customise with `addActionsColumn`:

```ts
addActionsColumn(
  columns,
  {
    onEdit: (item: RowType) => navigateTo(entityEditUrl('your_entity', item._id)),
    onCopy: (item: RowType) => handleCopy(item),
    onDelete: (item: RowType) => handleDelete(item._id),
    disabledActions: (item: RowType) => (item.status !== 'draft' ? ['delete'] : []),
  },
  'actions', // or 'edit' / 'delete' for a single button
  ['edit', 'copy', 'delete'],
)
```

The available actions are the fourth argument, not a prop: an `availableActions` inside the props is overwritten.

`disabledActions` can be a static array or a per-row callback. Use `'remove'` (with `onRemove`, never on by default) when the row leaves the list rather than being deleted.

A single `'delete'` button takes `disabled` and `ariaLabel` per row, as functions of the TanStack row: `{ disabled: ({ original }) => original.locked }`.

## Locked rows

Never write a cell for a lock. `columnLocks: { name: (row) => (row.locked ? reason : undefined) }` in `getColumns` puts it after the name, with the reason on hover (`default` and `link` columns). Turn off the row's checkbox with `TableView`'s `canSelectRow` and its remove button with the per-row `disabled` above.

## Product cell

Use the `'product'` column type (or `TableCellProduct` directly) to show image + name + article number. The row data needs `articleNumber` and `image` (or `thumbnail`/`primaryImage`) alongside the accessor field. Prefer the column type over manual `h()` calls.

## Minimal mode — full setup

```vue
<script setup lang="ts">
const { getColumns } = useColumns<QuotationItemRow>()
const columns = getColumns(itemRows.value, {
  includeColumns: ['productName', 'skuId', 'quantity', 'unitPrice'],
  sortable: false,
  columnTypes: { quantity: 'editable-number', unitPrice: 'editable-currency' },
  columnCellProps: {
    quantity: { onChange: handleQtyChange },
    unitPrice: { onChange: handlePriceChange },
  },
})
</script>

<template>
  <TableView :columns="columns" :data="itemRows" :mode="TableMode.Minimal" />
</template>
```

## Verify

- Minimal mode: no pagination, no sort arrows, no outer border
- Editable cells: onChange/onBlur fire correctly; values update reactively
- Copy action: creates entity → shows toast → navigates to new URL
- Typecheck passes (`h(TableCellEditable<RowType>, {...})` generic syntax)
