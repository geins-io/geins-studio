// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseChangelogChanges } from '../changelog';

describe('parseChangelogChanges', () => {
  it('returns nothing for a missing or broken value', () => {
    expect(parseChangelogChanges(undefined)).toEqual([]);
    expect(parseChangelogChanges('{not json')).toEqual([]);
    expect(parseChangelogChanges('null')).toEqual([]);
  });

  it('reads the list shape', () => {
    expect(
      parseChangelogChanges(
        JSON.stringify([
          { p: 'status', c: ['draft', 'pending'] },
          { p: 'name', c: ['Offer'] },
          { p: 'items', c: [] },
        ]),
      ),
    ).toEqual([
      { property: 'status', from: 'draft', to: 'pending' },
      { property: 'name', value: 'Offer' },
      { property: 'items' },
    ]);
  });

  it('reads value changes in the map shape, booleans included', () => {
    expect(
      parseChangelogChanges('{"active":{"from":true,"to":false}}'),
    ).toEqual([{ property: 'active', from: 'true', to: 'false' }]);
  });

  it('shows a value set on create as the value', () => {
    expect(
      parseChangelogChanges(
        '{"name":{"from":null,"to":"Fjord"},"accountId":{"from":null,"to":4}}',
      ),
    ).toEqual([
      { property: 'name', value: 'Fjord' },
      { property: 'accountId', value: '4' },
    ]);
  });

  it('shows a cleared value as from → -', () => {
    expect(parseChangelogChanges('{"accountId":{"from":4,"to":""}}')).toEqual([
      { property: 'accountId', from: '4', to: '-' },
    ]);
  });

  it('reads list changes in the map shape', () => {
    expect(
      parseChangelogChanges(
        '{"districts":{"added":[1,2],"removed":[3]},"accounts":{"added":[],"removed":[]}}',
      ),
    ).toEqual([
      { property: 'districts', value: '+1, +2, −3' },
      { property: 'accounts' },
    ]);
  });

  it('skips malformed changes instead of throwing', () => {
    expect(
      parseChangelogChanges('[null, 5, {"c":["a"]}, {"p":"name","c":"x"}]'),
    ).toEqual([{ property: 'name' }]);
    expect(parseChangelogChanges('{"note":null,"other":"x"}')).toEqual([
      { property: 'note' },
      { property: 'other' },
    ]);
  });
});
