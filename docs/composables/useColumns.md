# `useColumns`

The `useColumns` composable provides comprehensive utilities for generating and managing data table columns with automatic type inference, styling, and advanced features. It supports multiple column types, editable cells, actions, and responsive design patterns.

::: tip
This composable is designed to work seamlessly with `@tanstack/vue-table` and the application's design system components.
:::

## Features

- **Automatic column generation** from data with intelligent type inference
- **Multiple column types** (text, currency, date, image, status, editable, etc.)
- **Responsive design** with adaptive styling for different screen sizes
- **Selectable rows** with checkbox column support
- **Sortable columns** with custom header components
- **Action columns** for row-specific operations (edit, delete, custom actions)
- **Editable cells** with inline editing capabilities
- **Link columns** for both internal entity navigation and external URLs
- **Expandable rows** for hierarchical data display with parent-child relationships
- **Localization support** for column titles and formatting
- **Customizable styling** and cell renderers

## Usage

### Basic Usage Example

```ts
// Simple column generation from data
const { getColumns } = useColumns<Product>();
const columns = getColumns(products.value);
```

### Advanced Usage Example

```vue
<script setup lang="ts">
import type { Product } from '#shared/types';

// Fetch data mock example
const { data: products } = await useFetch<Product[]>('/api/products');

// Configure columns
const { getColumns, addActionsColumn } = useColumns<Product>();
const getEntityUrl = (id: string) => entityEditUrl('your_entity', id); // from #shared/utils/entities

const columnOptions = {
  selectable: true,
  linkColumns: {
    name: {
      url: getEntityUrl('{id}'), // -> /pim/product/{id}
      idField: '_id', // Will replace {id} with product._id
    },
  },
  columnTypes: {
    name: 'link',
    price: 'currency',
    active: 'status',
    thumbnail: 'image',
  },
  columnTitles: {
    name: 'Product Name',
    thumbnail: '',
  },
};

let columns = getColumns(products.value, columnOptions);
columns = addActionsColumn(columns, {
  onEdit: (product) => navigateTo(getEntityUrl(`${product._id}`)),
  onDelete: (product) => handleDelete(product._id),
});
</script>

<template>
  <TableView :columns="columns" :data="products" />
</template>
```

## Column Options

### `selectable`

Enable a checkbox column for row selection. Default is `false`.

The header checkbox selects the current page and shows a partial (minus) state while only some page rows are selected. In expanding tables, a parent row's checkbox follows its sub-rows (checked when all are selected, partial when some are), and clicking it selects or clears all of them. A row `TableView`'s [`canSelectRow`](/components/table/TableView#locked-rows) locks gets a disabled checkbox, and the header ignores it (disabled when the page has no free row).

### `sortable`

Enable sorting for all columns. Default is `true`.

### `maxTextLength`

Maximum character length for text display before truncation. Default is `60`.

### `columnTitles`

Custom titles for columns. By default titles are generated from the key names. Use this option to override specific titles.

**Example**

```ts
columnTitles: {
  name: 'Product Name',
  price: 'Price (USD)',
}
```

### `columnTypes`

Define specific types for columns to control rendering and behavior. See [Column Types](#column-types) for for information.

**Example**

```ts
columnTypes: {
  name: 'link',
  price: 'currency',
}
```

### `sortableColumns`

Define sortable behavior for individual columns. Overrides the global `sortable` option.

**Example**

```ts
sortableColumns: {
  name: true,
  price: false,
}
```

### `excludeColumns`

Exclude specific columns from being displayed. These columns will be completely hidden from the table.

**Example**

```ts
excludeColumns: ['internalName', 'internalId'];
```

### `includeColumns`

Include only specific columns. When provided, only these columns will be displayed (acts as a whitelist).

**Example**

```ts
includeColumns: ['name', 'price', 'status'];
```

### `defaultColumns`

The columns visible by default. Use it on every list page that spreads API objects into its rows, so a field the Management API ships before Studio has built anything for it doesn't appear as a column in production. Any other generated column:

- is still built, with a title from its key, and listed in Column options so a user can turn it on
- gets `meta.defaultHidden: true`, and [`TableView`](/components/table/TableView#default-hidden-columns) starts it hidden, also for users with saved column options
- is left out when its value is an object or an array of objects and it has no `columnTypes` entry, since it would render `[object Object]`

A known column that should start hidden (e.g. `externalId`) is simply left off the list. To show a new field later, add it here and bump the list's [`columnsVersion`](/components/table/TableView#columnsversion): users who already opened the list have it saved as hidden.

Without `defaultColumns`, every generated column is visible. `includeColumns` is the strict alternative: unlisted columns aren't built at all.

**Example**

```ts
excludeColumns: ['meta', 'addresses', 'tags'],
defaultColumns: ['_id', 'name', 'active', 'vatNumber', 'channels'],
```

### `columnSizes`

Fixed column widths in px. Each sets the column's `size`, `minSize` and `maxSize`, overriding the width its type would give it. A `default` column otherwise has size `0`, which leaves its width to the browser's table layout, so it can take spare width meant for another column. Leave the column that should take the spare width out.

**Example**

```ts
columnSizes: {
  productCount: 120;
}
```

### `columnCellProps`

Pass additional props to specific column cell components. Useful for configuring editable columns, tooltips, and other interactive elements.

**Example**

```ts
columnCellProps: {
  price: {
    onBlur: (value: string | number, row: Row<Product>) => {
      // Handle new price value on blur
    },
  },
}
```

### `linkColumns`

Configure clickable links for specific columns. See [Link Columns](#link-columns) section for detailed examples.

**Example**

```ts
linkColumns: {
  // Internal link — replaces {id} with the row's _id value
  name: {
    url: '/parent/entity/{id}',
    idField: '_id',
  },
  // External link — uses the cell value itself as the URL, opens in new tab
  website: {
    useValueAsUrl: true,
    external: true,
  },
  // Static external link
  docs: {
    url: 'https://example.com',
    external: true,
  },
}
```

The id is read from the row itself, so `idField` doesn't have to be a column in the table.

### `columnLocks`

Puts a lock after the value on rows that can't be changed here, with the reason on hover. Return the hover text for a locked row and `undefined` for any other. It works on text in a `default` column and on `link`; other types ignore it. It's only the mark: pair it with `TableView`'s [`canSelectRow`](/components/table/TableView#locked-rows) or a per-row `disabled` in [`addActionsColumn`](#addactionscolumn).

**Example**

```ts
columnLocks: {
  name: (row) =>
    row.readOnly
      ? t('districts.read_only_tooltip', { source: row.source }) // "Maintained in Visma"
      : undefined,
},
```

### `iconColumns`

Set up a column of type `icon`. Give one `icon` for every row, or `resolveIcon` to pick the icon and an optional class per row. Add `entityKey` (or a raw `url`) with `idField` to make the icon a link. Without an `iconColumns` entry the cell is empty.

**Example**

```ts
columnTypes: { kind: 'icon' },
iconColumns: {
  kind: {
    resolveIcon: (row) =>
      row.external ? { icon: LucideGlobe } : { icon: LucideBuilding2 },
  },
},
```

## Properties and Methods

### `getBasicHeaderStyle`

```ts
getBasicHeaderStyle(
  table: Table<T>
): string
```

Returns the Tailwind CSS classes for basic header styling with responsive design support.

- **Parameters**:
  - `table`: The TanStack table instance
- **Returns**: CSS class string for header styling
- **Usage**: Mainly used internally, but available for custom header renderers

### `getBasicCellStyle`

```ts
getBasicCellStyle(
  table: Table<T>
): string
```

Returns the Tailwind CSS classes for basic cell styling with responsive design support.

- **Parameters**:
  - `table`: The TanStack table instance
- **Returns**: CSS class string for cell styling
- **Usage**: Mainly used internally, but available for custom cell renderers

### `getColumns`

```ts
getColumns(
  data: T[],
  options?: Partial<ColumnOptions<T>>
): ColumnDef<T>[]
```

Generates column definitions from data with intelligent type inference and customization options.

- **Parameters**:
  - `data`: Array of data objects to generate columns from
  - `options`: Optional configuration object. See [`Column Options`](#column-options) for full details.

- **Returns**: Array of TanStack table column definitions

:::warning NOTE
The `_type` field is most commonly not meant for display. Therefore, it is automatically excluded from column generation.
:::

### `extendColumns`

```ts
extendColumns(
  columns: ColumnDef<T>[],
  column: ColumnDef<T>
): ColumnDef<T>[]
```

Adds a new column to existing column definitions.

- **Parameters**:
  - `columns`: Existing column definitions array
  - `column`: New column definition to add
- **Returns**: Updated columns array with the new column

:::warning Never write a whole column set by hand
Build every table's columns with `getColumns`, and add or override only the column it can't make. That keeps headers, padding and cell styles the same in every table. ESLint catches the common form: an array with two or more hand-written columns. A special cell that a second table needs becomes a shared [column type](#column-types).
:::

### `addActionsColumn`

```ts
addActionsColumn(
  columns: ColumnDef<T>[],
  props: ActionsColumnProps<T>,
  type: 'actions' | 'delete' | 'edit' = 'actions',
  availableActions?: TableRowAction[]
): ColumnDef<T>[]

type TableRowAction = 'edit' | 'copy' | 'delete' | 'remove';
```

Adds an actions column for row-specific operations.

- **Parameters**:
  - `columns`: Existing column definitions
  - `props`: Props and listeners for the action component. `disabled` and `ariaLabel` can be functions of the TanStack `row`, for a value per row; anything else is the same on every row
  - `type`: Type of actions column (default: 'actions')
  - `availableActions`: Available actions for the row
- **Returns**: Updated columns with actions column added to the end

**Example**

```ts
// A remove button per row, off on locked rows
addActionsColumn(
  columns,
  {
    disabled: ({ original }) => original.locked,
    ariaLabel: ({ original }) => `${t('remove')} ${original.name}`,
    onDelete: (row) => remove(row._id),
  },
  'delete',
);
```

`disabled` and `ariaLabel` are for the `delete` type. The row menu (`actions`) turns off single entries with [`disabledActions`](/components/table/cell/TableCellActions#disabledactions).

### `addExpandingColumn`

```ts
addExpandingColumn(
  columns: ColumnDef<T>[]
): ColumnDef<T>[]
```

Adds an expander column at the beginning of the columns array for hierarchical data display. This column provides expand/collapse functionality for rows with sub-rows.

- **Parameters**:
  - `columns`: Existing column definitions
- **Returns**: Updated columns with expander column added at the beginning
- **Usage**: Used with `TableView` when `enableExpanding` is true to show/hide child rows

### `orderAndFilterColumns`

```ts
orderAndFilterColumns(
  columns: ColumnDef<T>[],
  keys: ColumnKey<T>[]
): ColumnDef<T>[]
```

Reorders and filters columns based on provided keys. Only provided keys will be included in the result, in the specified order.

- **Parameters**:
  - `columns`: Column definitions to reorder
  - `keys`: Array of column keys in desired order
- **Returns**: Reordered and filtered columns

### `orderColumnLast`

```ts
orderColumnLast(
  columns: ColumnDef<T>[],
  key: ColumnKey<T>
): ColumnDef<T>[]
```

Moves a specific column to the end of the columns array.

- **Parameters**:
  - `columns`: Column definitions array
  - `key`: Key of column to move to last position
- **Returns**: Reordered columns array

## Column Types

### Inferred Types

When no specific `columnTypes` are provided, the system automatically infers types based on key names:

- Keys containing **date** are inferred as `date`
- Keys containing **price** or **amount** are inferred as `currency`
- Keys containing **image**, **img**, or **thumbnail** are inferred as `image`
- Keys exactly named **channels** are inferred as `channels`
- Keys exactly named **tags** are inferred as `tags`
- Keys exactly named **active** or **status** are inferred as `status`
- All other keys default to `default` type (which handles strings, booleans, and arrays in a graceful manner)

`product` and every other type below is never inferred: set it in `columnTypes`.

### Column Types Overview

| Type                  | Description                                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| `default`             | Basic text display with truncation, boolean indicators, and array formatting                                   |
| `product`             | Displays product info (image, name, article number) using `TableCellProduct`                                   |
| `currency`            | Expects object with `price` and `currency` properties, displays formatted currency                             |
| `percentage`          | Read-only number with a `%` prefix, in the same prefixed layout as `currency` (`TableCellCurrency`)            |
| `date`                | Formats to date using current locale                                                                           |
| `image`               | Displays images as small thumbnails with alt text                                                              |
| `link`                | Creates clickable links — internal via NuxtLink or external (`<a>` with icon) via `useValueAsUrl` / `external` |
| `channels`            | Shows the channels' names, separated by commas, using `TableCellChannels`                                      |
| `tags`                | Displays string arrays as tag badge components using `TableCellTags`                                           |
| `status`              | Shows status indicators for string or boolean values using `TableCellStatus`                                   |
| `tooltip`             | Text with hover tooltip functionality using `TableCellTooltip`                                                 |
| `code`                | Monospace code snippet using `TableCellCode`                                                                   |
| `flag`                | Country flag with a label using `TableCellFlag`                                                                |
| `icon`                | Icon per column or per row, set up in [`iconColumns`](#iconcolumns)                                            |
| `filesize`            | Number of bytes as a readable file size                                                                        |
| `switch`              | Toggle in the row using `TableCellSwitch`                                                                      |
| `editable-string`     | Inline editable text field using `TableCellEditable`                                                           |
| `editable-number`     | Inline editable number input using `TableCellEditable`                                                         |
| `editable-currency`   | Inline editable currency input with formatting using `TableCellEditable`                                       |
| `editable-percentage` | Inline editable percentage input using `TableCellEditable`                                                     |

The type also has `price` and `number`, which `getColumns` doesn't format: they show the plain value. Use `currency` for money. The expander, checkbox and actions columns come from `addExpandingColumn`, `selectable` and `addActionsColumn`, not from `columnTypes`.

### Editable Columns

```ts
// Configure editable columns with handlers
const editableOptions: ColumnOptions<Product> = {
  columnTypes: {
    price: 'editable-currency',
    discount: 'editable-percentage',
  },
  columnCellProps: {
    price: {
      onBlur: (value: string | number, row: Row<Product>) => {
        // Handle new price value on blur
      },
    },
    discount: {
      onChange: (value: string | number, row: Row<Product>) => {
        // Handle new discount value on change
      },
    },
  },
};
```

### Hierarchical data (expanding rows)

Use `addExpandingColumn` to add support for expandable parent-child rows. This is useful for displaying nested data like products with SKUs.

```vue
<script setup lang="ts">
const { getColumns, addExpandingColumn } = useColumns<DataItem>();

// Data with nested children
const hierarchicalData = ref<DataItem[]>([
  {
    _id: '1',
    name: 'Parent Item 1',
    children: [
      { _id: '1-1', name: 'Child Item 1.1' },
      { _id: '1-2', name: 'Child Item 1.2' },
    ],
  },
  {
    _id: '2',
    name: 'Parent Item 2',
    children: [{ _id: '2-1', name: 'Child Item 2.1' }],
  },
]);

let columns = getColumns(hierarchicalData.value);
columns = addExpandingColumn(columns);
</script>

<template>
  <TableView
    :columns="columns"
    :data="hierarchicalData"
    :enable-expanding="true"
    :get-sub-rows="(row) => row.children"
  />
</template>
```

:::tip
When using hierarchical data, the `TableView` component automatically filters and searches through both parent and child rows, expanding parents when children match the search criteria.
:::

## Dependencies

This composable depends on:

1. **`@tanstack/vue-table`**: Core table functionality and type definitions
2. **`useViewport`**: Responsive design support
3. **`useAccountStore`**: Currency and localization settings

## Integration with Entity System

The `useColumns` composable integrates seamlessly with the entity system:

```ts
// Combine with entityEditUrl for entity linking
const getEntityUrl = (id: string) => entityEditUrl('your_entity', id); // from #shared/utils/entities
const { getColumns } = useColumns<Product>();

const columns = getColumns(products.value, {
  columnTypes: { name: 'link' },
  linkColumns: {
    name: {
      url: getEntityUrl('{id}'), // Uses current entity context
      idField: '_id',
    },
  },
});
```

## Type Definitions

### Column Options

```ts
function useColumns<T>(): UseColumnsReturnType<T>;

interface ColumnOptions<T> {
  selectable?: boolean;
  sortable?: boolean;
  maxTextLength?: number;
  columnTitles?: Partial<Record<StringKeyOf<T>, string>>;
  columnTypes?: ColumnTypes<T>;
  sortableColumns?: Partial<Record<StringKeyOf<T>, boolean>>;
  excludeColumns?: StringKeyOf<T>[];
  includeColumns?: StringKeyOf<T>[];
  defaultColumns?: StringKeyOf<T>[];
  columnCellProps?: Partial<Record<StringKeyOf<T>, Record<string, unknown>>>;
  linkColumns?: Partial<Record<StringKeyOf<T>, LinkColumnConfig<T>>>;
  iconColumns?: Partial<Record<StringKeyOf<T>, IconColumnConfig<T>>>;
  columnLocks?: Partial<Record<StringKeyOf<T>, (row: T) => string | undefined>>;
  columnSizes?: Partial<Record<StringKeyOf<T>, number>>;
}

type ColumnTypes<T> = Partial<Record<StringKeyOf<T>, ColumnType>>;

type ColumnKey<T> = keyof T | ColumnType;

interface LinkColumnConfig<T> {
  url?: string;
  idField?: StringKeyOf<T>;
  /** Use the cell value itself as the URL */
  useValueAsUrl?: boolean;
  /** Render as an external link (opens in new tab, shows external icon) */
  external?: boolean;
}

interface IconColumnConfig<T> {
  /** Static icon for all rows */
  icon?: Component;
  /** Derive icon + optional CSS class from the row data */
  resolveIcon?: (row: T) => { icon: Component; class?: string } | undefined;
  /** Registry entity key; the link is `entityEditUrl(entityKey, row[idField])` */
  entityKey?: EntityKeyWithRoute;
  /** Raw URL template (`/path/{id}`) or static URL, for non-registry links */
  url?: string;
  idField?: StringKeyOf<T>;
}

/** Props and listeners for `addActionsColumn`, passed to each row's cell */
interface ActionsColumnProps<T> {
  disabled?: boolean | ((row: Row<T>) => boolean);
  /** The button's accessible name, for the `delete` type */
  ariaLabel?: string | ((row: Row<T>) => string);
  [prop: string]: unknown;
}

type StringKeyOf<T> = Extract<keyof T, string>;

type EditableColumnType = 'string' | 'number' | 'currency' | 'percentage';

export type ColumnType =
  | 'default'
  | 'currency'
  | 'percentage'
  | 'price'
  | 'date'
  | 'number'
  | 'filesize'
  | 'image'
  | 'icon'
  | 'link'
  | 'select'
  | 'actions'
  | 'expander'
  | 'channels'
  | 'tags'
  | 'status'
  | 'code'
  | 'tooltip'
  | 'product'
  | 'flag'
  | 'switch'
  | `editable-${EditableColumnType}`;
```

### Return Type

```ts
interface UseColumnsReturnType<T> {
  getBasicHeaderStyle: (table: Table<T>) => string;
  getBasicCellStyle: (table: Table<T>) => string;
  getColumns: (
    data: T[],
    options?: Partial<ColumnOptions<T>>,
  ) => ColumnDef<T>[];
  extendColumns: (
    columns: ColumnDef<T>[],
    column: ColumnDef<T>,
  ) => ColumnDef<T>[];
  addActionsColumn: (
    columns: ColumnDef<T>[],
    props: ActionsColumnProps<T>,
    type?: 'actions' | 'delete' | 'edit',
    availableActions?: TableRowAction[],
  ) => ColumnDef<T>[];
  addExpandingColumn: (columns: ColumnDef<T>[]) => ColumnDef<T>[];
  orderAndFilterColumns: (
    columns: ColumnDef<T>[],
    keys: ColumnKey<T>[],
  ) => ColumnDef<T>[];
  orderColumnLast: (
    columns: ColumnDef<T>[],
    key: ColumnKey<T>,
  ) => ColumnDef<T>[];
}

type TableRowAction = 'edit' | 'copy' | 'delete' | 'remove';
```
