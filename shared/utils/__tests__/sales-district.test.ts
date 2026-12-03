// @vitest-environment node
import { describe, it, expect } from 'vitest';
import type { SalesOrganization, SalesRep } from '#shared/types';
import {
  formatSalesSource,
  getDistrictDeleteBlock,
  organizationsHoldingDistrict,
  toItems,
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

describe('formatSalesSource', () => {
  it('capitalises the source id', () => {
    expect(formatSalesSource('monitor')).toBe('Monitor');
    expect(formatSalesSource('')).toBe('');
  });
});
