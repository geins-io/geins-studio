// @vitest-environment node
import { describe, it, expect } from 'vitest';
import type { SalesCoverageRep, SalesRep } from '#shared/types';
import {
  findDistrictPlacement,
  sameSalesReps,
  splitCompanySalesReps,
} from '../company-sales';

const COMPANY = 'c1';

const grant = (id: string, readOnly = false) => ({
  _id: id,
  _type: 'geins.wholesale_sales_grant',
  source: readOnly ? 'monitor' : 'sonora',
  readOnly,
});

const rep = (
  id: string,
  accounts: SalesRep['accounts'] = [],
): Pick<SalesRep, '_id' | 'accounts'> => ({ _id: id, accounts });

const coverageRep = (
  id: string,
  access: SalesCoverageRep['access'],
  grantedTo: SalesCoverageRep['grantedTo'] = 'salesRep',
): SalesCoverageRep => ({
  _id: id,
  _type: 'geins.wholesale_sales_rep',
  displayName: id,
  salesOrganizationId: 'o1',
  salesOrganizationName: 'Internal',
  access,
  grantedTo,
});

describe('splitCompanySalesReps', () => {
  it('reads direct reps from their own grants', () => {
    const result = splitCompanySalesReps(
      COMPANY,
      [rep('r1', [grant(COMPANY)]), rep('r2', [grant('other')]), rep('r3')],
      [],
    );
    expect(result.direct).toEqual(['r1']);
    expect(result.locked).toEqual([]);
  });

  it('locks a read-only direct grant', () => {
    const result = splitCompanySalesReps(
      COMPANY,
      [rep('r1', [grant(COMPANY, true)]), rep('r2', [grant(COMPANY)])],
      [],
    );
    expect(result.direct).toEqual(['r1', 'r2']);
    expect(result.locked).toEqual(['r1']);
  });

  it('lists coverage reps reaching through the district, not direct ones', () => {
    const result = splitCompanySalesReps(
      COMPANY,
      [rep('r1', [grant(COMPANY)])],
      [
        coverageRep('r1', 'both'),
        coverageRep('r2', 'district'),
        coverageRep('r3', 'district', 'organization'),
        coverageRep('r4', 'direct', 'organization'),
      ],
    );
    expect(result.throughDistrict.map((r) => r._id)).toEqual(['r2', 'r3']);
  });

  it('keeps a rep coverage calls both/both off the direct list without its own grant', () => {
    const result = splitCompanySalesReps(
      COMPANY,
      [rep('r1')],
      [coverageRep('r1', 'both', 'both')],
    );
    expect(result.direct).toEqual([]);
    expect(result.throughDistrict.map((r) => r._id)).toEqual(['r1']);
  });
});

describe('findDistrictPlacement', () => {
  const districts = [
    { _id: 'd1', accounts: [grant(COMPANY, true), grant('other')] },
    { _id: 'd2', accounts: [] },
  ];

  it('finds the company row in its district', () => {
    expect(findDistrictPlacement(districts, 'd1', COMPANY)?.readOnly).toBe(
      true,
    );
  });

  it('answers nothing without a district or row', () => {
    expect(findDistrictPlacement(districts, '', COMPANY)).toBeUndefined();
    expect(findDistrictPlacement(districts, 'd2', COMPANY)).toBeUndefined();
    expect(findDistrictPlacement(districts, 'd9', COMPANY)).toBeUndefined();
  });
});

describe('sameSalesReps', () => {
  it('ignores order', () => {
    expect(sameSalesReps(['a', 'b'], ['b', 'a'])).toBe(true);
  });

  it('sees an added or removed rep', () => {
    expect(sameSalesReps(['a'], ['a', 'b'])).toBe(false);
    expect(sameSalesReps(['a', 'b'], ['a', 'c'])).toBe(false);
  });
});
