// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { keepLockedTags } from '../locked-tags';

describe('keepLockedTags', () => {
  it('passes the update through without locked ids', () => {
    expect(keepLockedTags(['a', 'b'], ['b'])).toEqual(['b']);
  });

  it('puts a dropped locked id back in its place', () => {
    expect(keepLockedTags(['l', 'a', 'b'], ['a', 'b'], ['l'])).toEqual([
      'l',
      'a',
      'b',
    ]);
    expect(keepLockedTags(['a', 'l', 'b'], ['a', 'b'], ['l'])).toEqual([
      'a',
      'l',
      'b',
    ]);
  });

  it('removes unlocked ids and appends added ones', () => {
    expect(keepLockedTags(['l', 'a'], ['l'], ['l'])).toEqual(['l']);
    expect(keepLockedTags(['l', 'a'], ['a', 'c'], ['l'])).toEqual([
      'l',
      'a',
      'c',
    ]);
  });
});
