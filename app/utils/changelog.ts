import type {
  ChangelogChange,
  ChangelogChangeMap,
  ChangelogFieldChange,
  ChangelogListChange,
  ChangelogParsedChange,
  ChangelogScalar,
} from '#shared/types';

function isListChange(
  change: ChangelogFieldChange | ChangelogListChange,
): change is ChangelogListChange {
  return 'added' in change || 'removed' in change;
}

function changelogValue(value?: ChangelogScalar): string | undefined {
  return value === null || value === undefined || value === ''
    ? undefined
    : String(value);
}

/**
 * Reads a changelog entry's `changes` JSON. The order and quotation services
 * send a list (`[{ p, c: [from, to] }]`), the wholesale services a map
 * (`{ active: { from, to } }`, `{ districts: { added, removed } }`).
 */
export function parseChangelogChanges(
  changesJson?: string,
): ChangelogParsedChange[] {
  if (!changesJson) return [];
  let raw: ChangelogChange[] | ChangelogChangeMap | null;
  try {
    raw = JSON.parse(changesJson);
  } catch {
    return [];
  }
  if (!raw || typeof raw !== 'object') return [];

  // Entries are API data: skip a malformed change instead of breaking the tab.
  if (Array.isArray(raw)) {
    return raw.flatMap((change) => {
      if (!change?.p) return [];
      const values = Array.isArray(change.c) ? change.c : [];
      if (values.length >= 2)
        return { property: change.p, from: values[0], to: values[1] };
      if (values.length === 1) return { property: change.p, value: values[0] };
      return { property: change.p };
    });
  }

  return Object.entries(raw).map(([property, change]) => {
    if (!change || typeof change !== 'object') return { property };
    if (isListChange(change)) {
      const value = [
        ...(Array.isArray(change.added) ? change.added : []).map(
          (item) => `+${item}`,
        ),
        ...(Array.isArray(change.removed) ? change.removed : []).map(
          (item) => `−${item}`,
        ),
      ].join(', ');
      return value ? { property, value } : { property };
    }
    const from = changelogValue(change.from);
    const to = changelogValue(change.to);
    if (from !== undefined && to !== undefined) return { property, from, to };
    if (to !== undefined) return { property, value: to };
    // A cleared value, e.g. an unlinked company.
    if (from !== undefined) return { property, from, to: '-' };
    return { property };
  });
}
