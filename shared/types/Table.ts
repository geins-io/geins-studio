import type { StringKeyOf } from './Global';
import type { EntityKeyWithRoute } from '../utils/entities';
import '@tanstack/vue-table';
import type { Row, RowData } from '@tanstack/vue-table';
import type { Component } from 'vue';

export type TableRowAction = 'edit' | 'copy' | 'delete' | 'remove';

/** Props and listeners for `addActionsColumn`, passed to each row's cell. */
export interface ActionsColumnProps<T> {
  disabled?: boolean | ((row: Row<T>) => boolean);
  /** The button's accessible name, for the `delete` type. */
  ariaLabel?: string | ((row: Row<T>) => string);
  [prop: string]: unknown;
}

export const enum TableMode {
  Simple = 'simple',
  Advanced = 'advanced',
  Minimal = 'minimal',
  /** A short list inside a card (dashboard widgets): no paging or sorting */
  Compact = 'compact',
}

/**
 * Who pages, sorts and searches the rows. Orthogonal to `TableMode`; `server`
 * needs pagination, so it isn't supported with `TableMode.Minimal`.
 */
export type TableDataSource = 'client' | 'server';

export type EditableColumnType =
  | 'string'
  | 'number'
  | 'currency'
  | 'percentage';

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

export type ColumnTypes<T> = Partial<Record<StringKeyOf<T>, ColumnType>>;

export type ColumnKey<T> = keyof T | ColumnType;

export interface LinkColumnConfig<T> {
  /**
   * Registry entity key — the row's link is built as
   * `entityEditUrl(entityKey, row[idField])`. Preferred for links to an
   * entity's `[id]` page; requires `idField`. Use `url` instead for
   * external / filtered-list / non-registry links.
   */
  entityKey?: EntityKeyWithRoute;
  /** Raw URL template (`/path/{id}`) or static URL — for non-registry links. */
  url?: string;
  idField?: StringKeyOf<T>;
  /** Use the cell value itself as the URL */
  useValueAsUrl?: boolean;
  /** Render as an external link (opens in new tab, shows external icon) */
  external?: boolean;
  /** Override the shared maxTextLength for this column only */
  maxTextLength?: number;
}

export interface IconColumnConfig<T> {
  /** Static icon for all rows */
  icon?: Component;
  /** Derive icon + optional CSS class from the row data */
  resolveIcon?: (row: T) => { icon: Component; class?: string } | undefined;
  /** Registry entity key — link built as `entityEditUrl(entityKey, row[idField])`. */
  entityKey?: EntityKeyWithRoute;
  /** Raw URL template (`/path/{id}`) or static URL — for non-registry links. */
  url?: string;
  idField?: StringKeyOf<T>;
}

export interface ColumnOptions<T> {
  selectable?: boolean;
  sortable?: boolean;
  columnTitles?: Partial<Record<StringKeyOf<T>, string>>;
  columnTypes?: ColumnTypes<T>;
  sortableColumns?: Partial<Record<StringKeyOf<T>, boolean>>;
  excludeColumns?: StringKeyOf<T>[];
  includeColumns?: StringKeyOf<T>[];
  /**
   * The columns visible by default. Any other generated column (a field the
   * API added before Studio built it) starts hidden but stays in Column
   * options; one holding an object is left out. Omit to show every column.
   */
  defaultColumns?: StringKeyOf<T>[];
  columnCellProps?: Partial<Record<StringKeyOf<T>, Record<string, unknown>>>;
  linkColumns?: Partial<Record<StringKeyOf<T>, LinkColumnConfig<T>>>;
  iconColumns?: Partial<Record<StringKeyOf<T>, IconColumnConfig<T>>>;
  /**
   * A lock after the value on rows that can't be changed here. Return its
   * hover text, or `undefined` for a row that isn't locked. For `default`
   * (text) and `link` columns.
   */
  columnLocks?: Partial<Record<StringKeyOf<T>, (row: T) => string | undefined>>;
  /** Fixed widths in px (`size`, `minSize` and `maxSize`); overrides the type's size. */
  columnSizes?: Partial<Record<StringKeyOf<T>, number>>;
  maxTextLength?: number;
}

declare module '@tanstack/vue-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    title?: string;
    type: ColumnType;
    skipInactiveDim?: boolean;
    /** Left out of `ColumnOptions.defaultColumns`: `TableView` starts it hidden. */
    defaultHidden?: boolean;
    /** Tints the column (header and cells) and bolds its text to draw the eye. */
    highlight?: boolean;
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface TableMeta<TData extends RowData> {
    mode: TableMode;
    entityKey: string;
  }
}
