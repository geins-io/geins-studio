// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import type { PagedResult, SalesOrganization, SalesRep } from '#shared/types';
import {
  fetchAllPages,
  pagedToBatchResult,
  formatSalesSource,
  getDistrictDeleteBlock,
  districtHolderRows,
  organizationsHoldingDistrict,
  toItems,
  NO_DISTRICT,
  districtFilterFromQuery,
  districtFilterToQuery,
  districtPlacementCall,
  diffDistrictCompanies,
  districtCompanyMoves,
  pickedAfterPartialSave,
} from '../sales-district';

const district = (overrides = {}) => ({
  _id: 'd1',
  readOnly: false,
  source: 'sonora',
  accountCount: 0,
  ...overrides,
});

const rep = (districts: SalesRep['districts']): SalesRep => ({
  _id: 'r1',
  _type: 'geins.wholesale_sales_rep',
  salesOrganizationId: 'o1',
  salesOrganizationName: 'Internal',
  displayName: 'Anna Berg',
  active: true,
  apiUsername: '',
  districts,
  accounts: [],
});

const grant = (_id: string, readOnly = false) => ({
  _id,
  _type: '',
  source: readOnly ? 'monitor' : 'sonora',
  readOnly,
});

const organization = (
  _id: string,
  districts: SalesOrganization['districts'],
): SalesOrganization => ({
  _id,
  _type: 'geins.wholesale_sales_organization',
  name: _id,
  type: 'external',
  active: true,
  isDefault: false,
  districts,
  accounts: [],
  tags: [],
  salesRepVisibility: 'own',
  createdAt: '',
  modifiedAt: '',
});

describe('getDistrictDeleteBlock', () => {
  it('allows an empty district nobody holds read-only', () => {
    expect(getDistrictDeleteBlock(district(), { reps: [] })).toBeNull();
    expect(
      getDistrictDeleteBlock(district(), { reps: [rep([grant('d1')])] }),
    ).toBeNull();
  });

  it('refuses a read-only district first', () => {
    expect(
      getDistrictDeleteBlock(district({ readOnly: true, accountCount: 3 })),
    ).toBe('read_only');
  });

  it('refuses while companies are placed in it', () => {
    expect(getDistrictDeleteBlock(district({ accountCount: 1 }))).toBe(
      'has_companies',
    );
  });

  it('refuses when a rep holds it through a read-only grant', () => {
    expect(
      getDistrictDeleteBlock(district(), {
        reps: [rep([grant('d2', true), grant('d1', true)])],
      }),
    ).toBe('read_only_grant');
  });

  it('ignores read-only grants to other districts', () => {
    expect(
      getDistrictDeleteBlock(district(), { reps: [rep([grant('d2', true)])] }),
    ).toBeNull();
  });
});

describe('organizationsHoldingDistrict', () => {
  it('keeps only organisations granted the district', () => {
    const result = organizationsHoldingDistrict(
      [
        organization('o1', [grant('d2'), grant('d1')]),
        organization('o2', [grant('d2')]),
        organization('o3', []),
      ],
      'd1',
    );
    expect(result.map((o) => o._id)).toEqual(['o1']);
  });
});

describe('districtHolderRows', () => {
  it('lists the organisations first, each linked to its page', () => {
    const rows = districtHolderRows({
      organizations: [organization('o1', [])],
      reps: [rep([])],
    });
    expect(rows).toEqual([
      {
        _id: 'organization-o1',
        name: 'o1',
        type: 'sales_organisation',
        salesOrganization: '',
        active: true,
        url: '/customers/sales-organisations/o1',
      },
      {
        _id: 'rep-r1',
        name: 'Anna Berg',
        type: 'sales_rep',
        salesOrganization: 'Internal',
        active: true,
        url: '/customers/sales-organisations/o1?tab=1&rep=r1',
      },
    ]);
  });

  it('names a rep without a display name by its Studio user, then its id', () => {
    const names = districtHolderRows({
      organizations: [],
      reps: [
        { ...rep([]), displayName: '', apiUsername: 'anna@example.com' },
        { ...rep([]), displayName: '' },
      ],
    }).map((row) => row.name);
    expect(names).toEqual(['anna@example.com', 'r1']);
  });
});

describe('toItems', () => {
  it('reads arrays and paged envelopes', () => {
    expect(toItems([1, 2])).toEqual([1, 2]);
    expect(toItems({ items: [3], totalCount: 1 })).toEqual([3]);
  });

  it('falls back to an empty list', () => {
    expect(toItems(null)).toEqual([]);
    expect(toItems({ items: 'x' })).toEqual([]);
  });
});

describe('pagedToBatchResult', () => {
  it('maps the wholesale page to the list query shape, with no batch', () => {
    const page: PagedResult<{ _id: string }> = {
      items: [{ _id: 'a1' }],
      page: 2,
      pageSize: 30,
      totalCount: 31,
      totalPages: 2,
      hasNextPage: false,
      hasPreviousPage: true,
    };
    expect(pagedToBatchResult(page)).toEqual({
      _id: '',
      page: 2,
      pageSize: 30,
      totalItemCount: 31,
      pageCount: 2,
      items: [{ _id: 'a1' }],
    });
  });

  it('is an empty first page without an answer', () => {
    expect(pagedToBatchResult(undefined)).toEqual({
      _id: '',
      page: 1,
      pageSize: 0,
      totalItemCount: 0,
      pageCount: 0,
      items: [],
    });
  });
});

describe('fetchAllPages', () => {
  const pageOf = (
    items: number[],
    hasNextPage: boolean,
  ): PagedResult<number> => ({
    items,
    page: 1,
    pageSize: items.length,
    totalCount: items.length,
    totalPages: 1,
    hasNextPage,
    hasPreviousPage: false,
  });

  it('reads from page 1 until hasNextPage is false', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce(pageOf([1, 2], true))
      .mockResolvedValueOnce(pageOf([3], false));
    expect(await fetchAllPages(fetchPage)).toEqual([1, 2, 3]);
    expect(fetchPage.mock.calls).toEqual([[1], [2]]);
  });

  it('stops on an empty page even when hasNextPage says more', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce(pageOf([1], true))
      .mockResolvedValueOnce(pageOf([], true));
    expect(await fetchAllPages(fetchPage)).toEqual([1]);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it('stops when a page answers nothing', async () => {
    const fetchPage = vi.fn().mockResolvedValue(undefined);
    expect(await fetchAllPages(fetchPage)).toEqual([]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('rejects when a page fails', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce(pageOf([1], true))
      .mockRejectedValueOnce(new Error('down'));
    await expect(fetchAllPages(fetchPage)).rejects.toThrow('down');
  });
});

describe('formatSalesSource', () => {
  it('capitalises the source id', () => {
    expect(formatSalesSource('monitor')).toBe('Monitor');
    expect(formatSalesSource('')).toBe('');
  });
});

describe('districtFilterFromQuery', () => {
  it('reads one id, a comma list and `none`', () => {
    expect(districtFilterFromQuery('4')).toEqual(['4']);
    expect(districtFilterFromQuery('4,7')).toEqual(['4', '7']);
    expect(districtFilterFromQuery(NO_DISTRICT)).toEqual([NO_DISTRICT]);
  });

  it('takes the first of repeated keys and drops blanks and duplicates', () => {
    expect(districtFilterFromQuery(['4,,4', '7'])).toEqual(['4']);
  });

  it('ignores a missing or empty param', () => {
    expect(districtFilterFromQuery(undefined)).toBeUndefined();
    expect(districtFilterFromQuery(null)).toBeUndefined();
    expect(districtFilterFromQuery('')).toBeUndefined();
    expect(districtFilterFromQuery(' , ')).toBeUndefined();
  });
});

describe('districtFilterToQuery', () => {
  it('writes the values as a comma list', () => {
    expect(districtFilterToQuery(['4', NO_DISTRICT])).toBe('4,none');
  });

  it('drops the key when nothing is selected', () => {
    expect(districtFilterToQuery(undefined)).toBeUndefined();
    expect(districtFilterToQuery([])).toBeUndefined();
  });

  it('round-trips with districtFilterFromQuery', () => {
    const values = ['4', '7', NO_DISTRICT];
    expect(districtFilterFromQuery(districtFilterToQuery(values))).toEqual(
      values,
    );
  });
});

describe('districtPlacementCall', () => {
  it('places a company in the target district', () => {
    expect(districtPlacementCall(undefined, '4')).toEqual({
      kind: 'add',
      districtId: '4',
    });
    expect(districtPlacementCall('', '4')).toEqual({
      kind: 'add',
      districtId: '4',
    });
  });

  it('moves a company from another district with the same call', () => {
    expect(districtPlacementCall('7', '4')).toEqual({
      kind: 'add',
      districtId: '4',
    });
  });

  it('removes a company from its current district for "No district"', () => {
    expect(districtPlacementCall('7', NO_DISTRICT)).toEqual({
      kind: 'remove',
      districtId: '7',
    });
  });

  it('makes no call when the company is already there', () => {
    expect(districtPlacementCall('4', '4')).toEqual({ kind: 'none' });
    expect(districtPlacementCall('', NO_DISTRICT)).toEqual({ kind: 'none' });
    expect(districtPlacementCall(undefined, NO_DISTRICT)).toEqual({
      kind: 'none',
    });
  });
});

describe('diffDistrictCompanies', () => {
  it('adds the picked companies that are not placed yet', () => {
    expect(diffDistrictCompanies(['a'], ['a', 'b', 'c'])).toEqual({
      add: ['b', 'c'],
      remove: [],
    });
  });

  it('removes the placed companies no longer picked', () => {
    expect(diffDistrictCompanies(['a', 'b'], ['b'])).toEqual({
      add: [],
      remove: ['a'],
    });
  });

  it('never removes a read-only placement', () => {
    expect(diffDistrictCompanies(['a', 'b'], [], ['a'])).toEqual({
      add: [],
      remove: ['b'],
    });
  });

  it('is empty when nothing changed, whatever the order', () => {
    expect(diffDistrictCompanies(['a', 'b'], ['b', 'a'])).toEqual({
      add: [],
      remove: [],
    });
  });
});

describe('districtCompanyMoves', () => {
  it('returns the picked companies placed in another district', () => {
    const picked = [
      { _id: 'a', salesDistrictId: 'd1' },
      { _id: 'b', salesDistrictId: 'd2' },
      { _id: 'c', salesDistrictId: '' },
      { _id: 'd' },
    ];
    expect(districtCompanyMoves(picked, 'd1')).toEqual([
      { _id: 'b', salesDistrictId: 'd2' },
    ]);
  });
});

describe('pickedAfterPartialSave', () => {
  const diff = {
    add: ['new-ok', 'new-failed', 'new-skipped'],
    remove: ['old-ok', 'old-failed'],
  };

  it('keeps the failed changes picked and drops the skipped ones', () => {
    // Saved now: the add that landed, plus the remove that failed.
    const savedIds = ['kept', 'new-ok', 'old-failed'];
    expect(
      pickedAfterPartialSave(savedIds, diff, ['new-failed', 'old-failed']),
    ).toEqual(['kept', 'new-ok', 'new-failed']);
  });

  it('is the saved ids when nothing failed', () => {
    expect(pickedAfterPartialSave(['a'], diff, [])).toEqual(['a']);
  });
});
