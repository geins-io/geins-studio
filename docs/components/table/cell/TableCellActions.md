# `TableCellActions`

`TableCellActions` is the standard row-actions cell — a `MoreHorizontal` trigger that opens a dropdown with edit / copy / delete / remove entries. Generic over the row type. Used in the `actions` column of [`TableView`](/components/table/TableView).

## Features

- Four built-in actions: `edit`, `copy`, `delete`, `remove` — toggle which appear via `availableActions`
- Labels are translated (`edit`, `copy`, `delete` and `remove` in the locale files)
- Per-row disable via `disabledActions` (array or function of the row)
- Emits typed events (`edit`, `copy`, `delete`, `remove`) carrying the row data
- Compact icon-only trigger, named "Actions" for screen readers, that scales between mobile and desktop

## Usage

### Basic Usage

[`addActionsColumn`](/composables/useColumns#addactionscolumn) adds the cell. The actions to show are its last argument.

```ts
addActionsColumn(
  columns,
  {
    onEdit: (row) => goToEdit(row._id),
    onDelete: (row) => deleteQuotation(row._id),
  },
  'actions',
  ['edit', 'delete'],
);
```

### Delete or remove

Use `delete` when the row's record is deleted, and `remove` when the row leaves this list, or goes first when the page is saved (a sales organisation's sales reps).

### Conditionally disable actions per row

```ts
addActionsColumn(columns, {
  disabledActions: (row) => (row.status === 'sent' ? ['delete'] : []),
  onDelete: (row) => deleteQuotation(row._id),
});
```

## Props

### `rowData`

```ts
rowData: T;
```

The full row passed back through events.

### `availableActions`

```ts
availableActions?: TableRowAction[]
```

Which actions render in the dropdown.

- **Default:** `['edit', 'copy', 'delete']`

### `disabledActions`

```ts
disabledActions?: TableRowAction[] | ((rowData: T) => TableRowAction[])
```

Which actions are disabled. Pass an array for static rules or a function for per-row decisions.

## Events

### `edit`

```ts
(rowData: T): T
```

Emitted when the user clicks Edit.

### `copy`

```ts
(rowData: T): T
```

Emitted when the user clicks Copy.

### `delete`

```ts
(rowData: T): T
```

Emitted when the user clicks Delete.

### `remove`

```ts
(rowData: T): T
```

Emitted when the user clicks Remove.

## Type Definitions

```ts
type TableRowAction = 'edit' | 'copy' | 'delete' | 'remove';
```

## Dependencies

- shadcn-vue [`DropdownMenu`](/components/shadcn-vue), `Button`
