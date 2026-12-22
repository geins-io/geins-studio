/**
 * A row selection update with every locked row kept as it was. TanStack skips
 * rows `enableRowSelection` refuses when it selects all, but clearing a page,
 * or the whole selection, deletes them too.
 */
export function keepLockedSelection(
  current: Record<string, boolean>,
  next: Record<string, boolean>,
  lockedIds: string[],
): Record<string, boolean> {
  if (!lockedIds.length) return next;
  const locked = new Set(lockedIds);
  const kept = Object.fromEntries(
    Object.entries(next).filter(([id]) => !locked.has(id)),
  );
  for (const id of lockedIds) {
    if (current[id]) kept[id] = true;
  }
  return kept;
}

/**
 * A list of ids with a table's selection applied to the ones it lets the user
 * pick. The rest (locked rows, ids the table doesn't show) stay as they are,
 * the list keeps its order and new picks go last.
 */
export function applyPickedIds(
  current: string[],
  pickableIds: string[],
  pickedIds: string[],
): string[] {
  const pickable = new Set(pickableIds);
  const picked = new Set(pickedIds);
  const kept = current.filter((id) => !pickable.has(id) || picked.has(id));
  const keptSet = new Set(kept);
  return [
    ...kept,
    ...[...picked].filter((id) => pickable.has(id) && !keptSet.has(id)),
  ];
}
