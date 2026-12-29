// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { SelectorList, SelectorListPicks } from '#shared/types';
import {
  isSelectorListRowFree,
  selectorListPicked,
  selectorListRemoved,
  selectorListTags,
  selectorListTickedIds,
  selectorListsSaved,
} from '../selector-lists';

interface CompanyRow {
  _id: string;
  name: string;
  districtId?: string;
}

const districts: SelectorList = {
  id: 'district',
  rows: [
    { _id: 'd1', name: 'North' },
    { _id: 'd2', name: 'South' },
  ],
  columns: [],
};
const companies = (
  overrides: Partial<SelectorList<CompanyRow>> = {},
): SelectorList<CompanyRow> => ({
  id: 'company',
  rows: [
    { _id: 'a1', name: 'Acme', districtId: 'd1' },
    { _id: 'a2', name: 'Bolt', districtId: 'd2' },
    { _id: 'a3', name: 'Cobalt' },
  ],
  columns: [],
  isCovered: (row, picks) =>
    !!row.districtId && !!picks.district?.includes(row.districtId),
  ...overrides,
});
const rowOf = (list: SelectorList<CompanyRow>, id: string) =>
  list.rows.find((row) => row._id === id)!;

describe('ticked and free rows', () => {
  it('ticks and locks the rows another pick gives', () => {
    const list = companies();
    const picks = { district: ['d1'], company: ['a3'] };
    expect(selectorListTickedIds(list, picks)).toEqual(['a3', 'a1']);
    expect(isSelectorListRowFree(list, rowOf(list, 'a1'), picks)).toBe(false);
    expect(isSelectorListRowFree(list, rowOf(list, 'a2'), picks)).toBe(true);
  });

  it('locks a fixed pick', () => {
    const list = companies({ fixedIds: ['a3'] });
    expect(isSelectorListRowFree(list, rowOf(list, 'a3'), {})).toBe(false);
  });
});

describe('selectorListPicked', () => {
  it('takes the free rows and leaves the rest of the picks', () => {
    const list = companies({ fixedIds: ['a3'] });
    // a1 is covered, a3 fixed and gone has no row: none is the user's to tick.
    const picks = { district: ['d1'], company: ['gone', 'a3'] };
    expect(selectorListPicked(list, picks, ['a1', 'a2'])).toEqual({
      district: ['d1'],
      company: ['gone', 'a3', 'a2'],
    });
  });

  it('keeps a covered pick, so it is back when the district goes', () => {
    const picks = { district: ['d1'], company: ['a1'] };
    expect(selectorListPicked(companies(), picks, ['a1'])).toEqual(picks);
  });
});

describe('selectorListsSaved', () => {
  const save = (list: SelectorList<CompanyRow>, picks: SelectorListPicks) =>
    selectorListsSaved([districts, list], { ids: [], lists: picks });

  it('drops the picks another pick gives', () => {
    expect(
      save(companies(), { district: ['d1'], company: ['a1', 'a2', 'a3'] }),
    ).toEqual({
      ids: [],
      lists: { district: ['d1'], company: ['a2', 'a3'] },
    });
  });

  it('keeps a fixed pick, covered or not', () => {
    expect(
      save(companies({ fixedIds: ['a1'] }), {
        district: ['d1'],
        company: ['a1'],
      }).lists,
    ).toEqual({ district: ['d1'], company: ['a1'] });
  });

  it('keeps a pick whose row is not loaded', () => {
    expect(
      save(companies(), { district: ['d1'], company: ['gone'] }).lists?.company,
    ).toEqual(['gone']);
  });
});

describe('selectorListTags', () => {
  it('shows one tag per pick, the id when its name is unknown', () => {
    expect(selectorListTags(districts, { district: ['d2', 'gone'] })).toEqual([
      { key: 'd2', label: 'South', removableIds: ['d2'] },
      { key: 'gone', label: 'gone', removableIds: ['gone'] },
    ]);
    expect(selectorListTags(districts, {})).toEqual([]);
  });

  it('has nothing to remove on a fixed pick', () => {
    const list = { ...districts, fixedIds: ['d1'] };
    expect(
      selectorListTags(list, { district: ['d1', 'd2'] }).map(
        (tag) => tag.removableIds,
      ),
    ).toEqual([[], ['d2']]);
  });

  it('shows one tag for all, whose × leaves the fixed ones', () => {
    const list = companies({
      fixedIds: ['a1'],
      tagLabel: (count) => `${count} companies`,
    });
    const picks = { company: ['a1', 'a2', 'a3'] };
    const [tag] = selectorListTags(list, picks);
    expect(tag).toEqual({
      key: 'company',
      label: '3 companies',
      removableIds: ['a2', 'a3'],
    });
    expect(selectorListRemoved(picks, 'company', tag!.removableIds)).toEqual({
      company: ['a1'],
    });
  });
});
