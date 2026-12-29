import type { BatchQueryFiltered, BatchQueryFilterGroup } from './Api';
import type { EntityBaseWithName } from './Global';
import type { ColumnDef } from '@tanstack/vue-table';

// SELECTOR

export const enum SelectorCondition {
  And = 'and',
  Or = 'or',
}

export const enum CompareCondition {
  LessThan = 'lt',
  GreaterThan = 'gt',
  Equal = 'eq',
}

export const enum SelectorMode {
  Simple = 'simple',
  Advanced = 'advanced',
}
export const enum SelectorSelectionType {
  Include = 'include',
  Exclude = 'exclude',
}
export const enum SelectorSelectionStrategy {
  All = 'all',
  None = 'none',
}

export const enum SelectorEntityType {
  Product = 'product',
  Sku = 'sku',
  Default = 'default',
}

export type SelectorSelectionOptionsId =
  | 'entity'
  | 'product'
  | 'category'
  | 'brand'
  | 'price'
  | 'stock'
  | 'import'
  | 'district'
  | 'company';

export interface CurrencyField {
  [currency: string]: number;
}

export interface PriceSelection {
  condition: CompareCondition;
  values: CurrencyField;
}

export interface StockSelection {
  condition: CompareCondition;
  quantity: number;
}

export type SelectorSelectionSimple = string[];

export interface SelectorSelectionQuery {
  condition?: SelectorCondition;
  categoryIds?: string[];
  brandIds?: string[];
  channelIds?: string[];
  currencyIds?: string[];
  countryIds?: string[];
  price?: PriceSelection[];
  stock?: StockSelection[];
  productIds?: string[];
}

export interface SelectorSelectionInternal extends Omit<
  SelectorSelectionQuery,
  'productIds'
> {
  ids?: string[];
  /** Picks in the caller's own lists (`SelectorList`). Never part of a query. */
  lists?: SelectorListPicks;
}

/** Picked ids by list. */
export type SelectorListPicks = Partial<
  Record<SelectorSelectionOptionsId, string[]>
>;

export type SelectorSelectionGroup =
  BatchQueryFilterGroup<SelectorSelectionQuery>;
export type SelectorSelectionQueryBase =
  BatchQueryFiltered<SelectorSelectionQuery>;

export interface SelectorSelectionInternalBase {
  include: SelectorSelectionInternal;
  exclude: SelectorSelectionInternal;
}

export interface SelectorSelectionSimpleBase {
  include: SelectorSelectionSimple;
  exclude: SelectorSelectionSimple;
}

export interface SelectorSelectionOption {
  id: SelectorSelectionOptionsId;
  group: keyof SelectorSelectionInternal;
  label?: string;
}

export interface SelectorEntity extends EntityBaseWithName {
  image?: string;
  thumbnail?: string;
  articleNumber?: string;
  skus?: SelectorEntity[];
  productId?: string | number;
  isCollapsed?: boolean;
}

/**
 * A list the caller hands the selector. Passing `lists` replaces the built-in
 * products, categories and brands.
 */
export interface SelectorList<
  // The lists of one selector hold different rows, hence the open default.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  T extends Pick<SelectorEntity, '_id' | 'name'> = any,
> {
  /** Its key in `selection.lists`, and the entity name in its labels. */
  id: SelectorSelectionOptionsId;
  /**
   * `name` is what the tags and the "Selected" list show. Build the rows without
   * the picks: a new array sends the table back to page 1.
   */
  rows: T[];
  /** From `getColumns()`, with `selectable`. */
  columns: ColumnDef<T>[];
  /** Must be shown as columns to be searched. Defaults to the name. */
  searchableFields?: Extract<keyof T, string>[];
  /** Picks nobody can remove: ticked and locked in the panel, no × on the tag. */
  fixedIds?: string[];
  /**
   * Another pick already gives this row, going by the panel's unsaved picks:
   * it shows ticked and locked, and saving drops it as a pick of its own.
   */
  isCovered?: (row: T, picks: SelectorListPicks) => boolean;
  /** One tag for all the picks. Without it, every pick has its own. */
  tagLabel?: (count: number) => string;
}
