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
    contentValue:
      hasItems && formatter ? (items ?? []).map(formatter).join(', ') : '',
  };
};
