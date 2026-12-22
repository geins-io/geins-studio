// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { applyPickedIds, keepLockedSelection } from '../table-selection';

describe('keepLockedSelection', () => {
  it('returns the update as is without locked rows', () => {
    const next = { a: true };
    expect(keepLockedSelection({ b: true }, next, [])).toBe(next);
  });

  it('keeps a selected locked row when the update clears it', () => {
    expect(
      keepLockedSelection({ locked: true, free: true }, {}, ['locked']),
    ).toEqual({ locked: true });
  });

  it('keeps an unselected locked row out when the update selects it', () => {
    expect(
      keepLockedSelection({}, { locked: true, free: true }, ['locked']),
    ).toEqual({ free: true });
  });

  it('leaves free rows to the update', () => {
    expect(
      keepLockedSelection(
        { locked: true, a: true },
        { locked: true, b: true },
        ['locked'],
      ),
    ).toEqual({ locked: true, b: true });
  });

  it('does not change the update it is given', () => {
    const next = { locked: true };
    keepLockedSelection({}, next, ['locked']);
    expect(next).toEqual({ locked: true });
  });
});

describe('applyPickedIds', () => {
  // `org` and `readOnly` are locked rows, `gone` isn't in the table.
  const pickable = ['a', 'b', 'c'];

  it('adds a new pick last', () => {
    expect(
      applyPickedIds(['readOnly', 'a'], pickable, [
        'org',
        'readOnly',
        'a',
        'c',
      ]),
    ).toEqual(['readOnly', 'a', 'c']);
  });

  it('keeps ids it cannot pick when the table clears', () => {
    expect(
      applyPickedIds(['gone', 'readOnly', 'a', 'org'], pickable, [
        'org',
        'readOnly',
      ]),
    ).toEqual(['gone', 'readOnly', 'org']);
  });

  it('keeps the order of what stays', () => {
    expect(applyPickedIds(['c', 'a', 'b'], pickable, ['a', 'b', 'c'])).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('adds a pick once', () => {
    expect(applyPickedIds([], pickable, ['b', 'b'])).toEqual(['b']);
  });
});
