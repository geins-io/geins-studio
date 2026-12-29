# `TableCellDelete`

`TableCellDelete` renders a single-purpose delete button cell — used when the only row action is "remove". Generic over the row type.

## Features

- Compact `X` button with `hover:text-negative`
- Disabled state for non-deletable rows
- Emits `delete` with the row data

## Usage

[`addActionsColumn`](/composables/useColumns#addactionscolumn) with the type `'delete'` adds the cell. `disabled` and `ariaLabel` can be functions of the row there.

```ts
addActionsColumn(
  columns,
  {
    disabled: ({ original }) => original.readOnly,
    ariaLabel: ({ original }) => `${t('remove')} ${original.name}`,
    onDelete: (row) => removeRule(row._id),
  },
  'delete',
);
```

## Props

### `rowData`

```ts
rowData: T;
```

The full row passed back through the `delete` event.

### `disabled`

```ts
disabled?: boolean
```

Disables the button.

- **Default:** `false`

### `ariaLabel`

```ts
ariaLabel?: string
```

The button's accessible name; it shows only an ×. Name the row where you can (e.g. "Remove {name}"), as [`SalesOrganizationRepCompanies`](/components/sales-organization/SalesOrganizationRepCompanies.md) does.

- **Default:** "Remove" (`$t('remove')`)

## Events

### `delete`

```ts
(rowData: T): T
```

Emitted when the user clicks the button.
