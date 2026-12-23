import type {
  SelectorList,
  SelectorListPicks,
  SelectorSelectionInternal,
} from '#shared/types';
import { applyPickedIds } from '#shared/utils/table-selection';

export interface SelectorListTag {
  key: string;
  label: string;
  /** What its × takes off; empty when nobody can remove it. */
  removableIds: string[];
}

type ListRow = SelectorList['rows'][number];

function coveredIds(list: SelectorList, picks: SelectorListPicks): string[] {
  return list.rows
    .filter((row) => list.isCovered?.(row, picks))
    .map((row) => row._id);
}

/** The row can be ticked and unticked: nobody else gives it or maintains it. */
export function isSelectorListRowFree(
  list: SelectorList,
  row: ListRow,
  picks: SelectorListPicks,
): boolean {
  return !list.fixedIds?.includes(row._id) && !list.isCovered?.(row, picks);
}

/** The rows shown ticked: the picks, and the ones another pick gives. */
export function selectorListTickedIds(
  list: SelectorList,
  picks: SelectorListPicks,
): string[] {
  return [...new Set([...(picks[list.id] ?? []), ...coveredIds(list, picks)])];
}

/** The picks after the table reported its ticked rows, locked ones included. */
export function selectorListPicked(
  list: SelectorList,
  picks: SelectorListPicks,
  tickedIds: string[],
): SelectorListPicks {
  const freeIds = list.rows
    .filter((row) => isSelectorListRowFree(list, row, picks))
    .map((row) => row._id);
  return {
    ...picks,
    [list.id]: applyPickedIds(picks[list.id] ?? [], freeIds, tickedIds),
  };
}

export function selectorListRemoved(
  picks: SelectorListPicks,
  id: SelectorList['id'],
  removedIds: string[],
): SelectorListPicks {
  return {
    ...picks,
    [id]: (picks[id] ?? []).filter((pick) => !removedIds.includes(pick)),
  };
}

/**
 * The selection the panel saves: a pick that another pick gives is dropped. A
 * fixed one stays, and so does one whose row isn't loaded.
 */
export function selectorListsSaved(
  lists: SelectorList[],
  selection: SelectorSelectionInternal,
): SelectorSelectionInternal {
  const picks = selection.lists ?? {};
  return {
    ...selection,
    lists: lists.reduce<SelectorListPicks>((saved, list) => {
      const fixed = list.fixedIds ?? [];
      const dropped = coveredIds(list, picks).filter(
        (id) => !fixed.includes(id),
      );
      return selectorListRemoved(saved, list.id, dropped);
    }, picks),
  };
}

export function selectorListTags(
  list: SelectorList,
  picks: SelectorListPicks,
): SelectorListTag[] {
  const ids = picks[list.id] ?? [];
  if (!ids.length) return [];
  const removable = ids.filter((id) => !list.fixedIds?.includes(id));
  if (list.tagLabel) {
    return [
      {
        key: list.id,
        label: list.tagLabel(ids.length),
        removableIds: removable,
      },
    ];
  }
  const names = new Map(list.rows.map((row) => [row._id, row.name]));
  return ids.map((id) => ({
    key: id,
    label: names.get(id) ?? id,
    removableIds: removable.includes(id) ? [id] : [],
  }));
}
