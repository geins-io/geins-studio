/** The most names a tooltip lists; `ContentTextTooltip` counts the rest. */
export const TOOLTIP_MAX_NAMES = 10;

/**
 * What a tooltip shows of a list: the first names, and how many more there are.
 * `total` is the real number when `names` holds only the first ones.
 */
export function tooltipNames(
  names: readonly string[],
  total = names.length,
): { text: string; more: number } {
  const shown = names.slice(0, TOOLTIP_MAX_NAMES);
  return {
    text: shown.map((name) => name.trim()).join(', '),
    more: Math.max(0, total - shown.length),
  };
}

interface TooltipOptions<T> {
  items?: T[];
  /**
   * The API's own count. When `items` is missing (their lookup failed) or
   * doesn't match it, the cell shows this count without a hover, so it never
   * disagrees with the API.
   */
  count?: number;
  entityKey: string;
  formatter?: (item: T) => string;
  emptyMessage?: string;
  t: (
    key: string,
    values?: Record<string, unknown>,
    pluralCount?: number,
  ) => string;
}

export const createTooltip = <T>(options: TooltipOptions<T>): Tooltip => {
  const { items, count, entityKey, formatter, emptyMessage, t } = options;

  const countOnly = count !== undefined && items?.length !== count;
  const total = countOnly ? count : (items?.length ?? 0);
  const hasItems = !countOnly && total > 0;

  return {
    disabled: !hasItems,
    displayValue: total
      ? t('nr_of_entity', { count: total, entityKey }, total)
      : emptyMessage || t('no_entity', { entityKey }, 2),
    contentValue: hasItems && formatter ? (items ?? []).map(formatter) : [],
  };
};
