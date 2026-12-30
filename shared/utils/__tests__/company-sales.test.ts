// @vitest-environment node
import { describe, it, expect } from 'vitest';
import type {
  ListFilterDefinition,
  SalesCoverageRep,
  SalesRep,
} from '#shared/types';
import {
  SELLS_FOR_US,
  companyFilterFromQuery,
  companyFilterToQuery,
  companyListFilterQuery,
  companyListFiltersFromQuery,
  directSalesRepsByCompany,
  findDistrictPlacement,
  reachingSalesFilterValues,
  salesOrganizationFilterOptions,
  salesRepFilterOptions,
  sameSalesReps,
  sellsForUsValue,
  splitCompanySalesReps,
  unionAccountIds,
} from '../company-sales';
import { matchesListFilters } from '../list-filter';
import { NO_DISTRICT } from '../sales-district';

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

describe('directSalesRepsByCompany', () => {
  it('lists each company with the reps whose own grants hold it', () => {
    const both = rep('r1', [grant('c1'), grant('c2')]);
    const one = rep('r2', [grant('c1', true)]);

    const byCompany = directSalesRepsByCompany([both, one, rep('r3')]);

    expect(byCompany.get('c1')).toEqual([both, one]);
    expect(byCompany.get('c2')).toEqual([both]);
    expect(byCompany.has('c3')).toBe(false);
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

describe('company sales filters', () => {
  interface Filters {
    salesRep?: string[];
    salesOrganization?: string[];
    sellsForUs?: string[];
  }
  interface Row {
    _id: string;
    salesOrganizationId?: string;
  }
  const filter = (name: keyof Filters): ListFilterDefinition<Filters> => ({
    name,
    label: name,
    kind: 'multiselect',
    options: [],
  });
  const definitions = [
    filter('salesRep'),
    filter('salesOrganization'),
    filter('sellsForUs'),
  ];
  const rows: Row[] = [
    { _id: 'c1' },
    { _id: 'c2', salesOrganizationId: 'org-partner' },
    { _id: 'c3' },
  ];
  // r1 and r2 are the organisation's active reps; only r2's own grant reaches c3.
  const repSets = new Map([
    ['r1', new Set(['c1'])],
    ['r2', new Set(['c1', 'c3'])],
    ['r3', new Set(['c2'])],
  ]);
  const orgSets = new Map([
    ['org-1', unionAccountIds([repSets.get('r1')!, repSets.get('r2')!])],
  ]);
  const kept = (filters: Filters) =>
    rows
      .filter((row) =>
        matchesListFilters(row, definitions, filters, {
          salesRep: (r) =>
            reachingSalesFilterValues(r._id, filters.salesRep, (id) =>
              repSets.get(id),
            ),
          salesOrganization: (r) =>
            reachingSalesFilterValues(r._id, filters.salesOrganization, (id) =>
              orgSets.get(id),
            ),
          sellsForUs: sellsForUsValue,
        }),
      )
      .map((row) => row._id);

  it('keeps every row with no filter picked', () => {
    expect(kept({})).toEqual(['c1', 'c2', 'c3']);
  });

  it('keeps the companies the picked rep reaches', () => {
    expect(kept({ salesRep: ['r1'] })).toEqual(['c1']);
    expect(kept({ salesRep: ['r2'] })).toEqual(['c1', 'c3']);
  });

  it('keeps the companies any of the picked reps reaches', () => {
    expect(kept({ salesRep: ['r1', 'r3'] })).toEqual(['c1', 'c2']);
  });

  it("keeps the companies any of the organisation's reps reach", () => {
    expect(kept({ salesOrganization: ['org-1'] })).toEqual(['c1', 'c3']);
  });

  it('keeps nothing for a pick whose companies have not loaded', () => {
    expect(kept({ salesRep: ['r9'] })).toEqual([]);
    expect(kept({ salesOrganization: ['org-9'] })).toEqual([]);
  });

  it('keeps the companies that are a sales organisation, or the others', () => {
    expect(kept({ sellsForUs: [SELLS_FOR_US.yes] })).toEqual(['c2']);
    expect(kept({ sellsForUs: [SELLS_FOR_US.no] })).toEqual(['c1', 'c3']);
  });

  it('combines filters with AND', () => {
    expect(kept({ salesRep: ['r2'], sellsForUs: [SELLS_FOR_US.no] })).toEqual([
      'c1',
      'c3',
    ]);
    expect(kept({ salesRep: ['r2'], sellsForUs: [SELLS_FOR_US.yes] })).toEqual(
      [],
    );
  });
});

describe('unionAccountIds', () => {
  it('lists each company once', () => {
    expect([
      ...unionAccountIds([new Set(['a', 'b']), new Set(['b', 'c']), new Set()]),
    ]).toEqual(['a', 'b', 'c']);
  });

  it('is empty for no sets (an organisation without active reps)', () => {
    expect(unionAccountIds([]).size).toBe(0);
  });
});

describe('sellsForUsValue', () => {
  it('reads an empty salesOrganizationId as no', () => {
    expect(sellsForUsValue({ salesOrganizationId: '' })).toBe(SELLS_FOR_US.no);
    expect(sellsForUsValue({})).toBe(SELLS_FOR_US.no);
    expect(sellsForUsValue({ salesOrganizationId: 'org' })).toBe(
      SELLS_FOR_US.yes,
    );
  });
});

describe('sales filter options', () => {
  it('labels reps with their organisation, sorted', () => {
    expect(
      salesRepFilterOptions([
        { _id: 'r2', displayName: 'Bo', salesOrganizationName: 'North' },
        { _id: 'r1', displayName: 'Anna', salesOrganizationName: 'South' },
      ]),
    ).toEqual([
      { value: 'r1', label: 'Anna – South' },
      { value: 'r2', label: 'Bo – North' },
    ]);
  });

  it('sorts organisations by name', () => {
    expect(
      salesOrganizationFilterOptions([
        { _id: 'o2', name: 'West' },
        { _id: 'o1', name: 'East' },
      ]).map((o) => o.label),
    ).toEqual(['East', 'West']);
  });
});

describe('companyFilterFromQuery / companyFilterToQuery', () => {
  it('reads one value or a comma list', () => {
    expect(companyFilterFromQuery(' r1 ')).toEqual(['r1']);
    expect(companyFilterFromQuery('r1,r2')).toEqual(['r1', 'r2']);
  });

  it('takes the first of repeated keys and drops blanks and duplicates', () => {
    expect(companyFilterFromQuery(['4,,4', '7'])).toEqual(['4']);
  });

  it('drops empty, missing and disallowed values', () => {
    expect(companyFilterFromQuery('')).toBeUndefined();
    expect(companyFilterFromQuery(' , ')).toBeUndefined();
    expect(companyFilterFromQuery(null)).toBeUndefined();
    expect(companyFilterFromQuery(undefined)).toBeUndefined();
    expect(companyFilterFromQuery('maybe', ['yes', 'no'])).toBeUndefined();
    expect(companyFilterFromQuery('maybe,no', ['yes', 'no'])).toEqual(['no']);
  });

  it('writes a comma list, or nothing', () => {
    expect(companyFilterToQuery(['4', NO_DISTRICT])).toBe('4,none');
    expect(companyFilterToQuery([])).toBeUndefined();
    expect(companyFilterToQuery(undefined)).toBeUndefined();
  });
});

describe('companyListFiltersFromQuery', () => {
  it('reads every filter, organisation spelt as in the route', () => {
    expect(
      companyListFiltersFromQuery({
        district: `d1,${NO_DISTRICT}`,
        salesRep: 'r1',
        salesOrganisation: 'org-1',
        sellsForUs: 'yes',
        q: 'acme',
      }),
    ).toEqual({
      district: ['d1', NO_DISTRICT],
      salesRep: ['r1'],
      salesOrganization: ['org-1'],
      sellsForUs: ['yes'],
    });
  });

  it('leaves out unset and invalid filters', () => {
    expect(
      companyListFiltersFromQuery({ sellsForUs: 'maybe', salesRep: '' }),
    ).toEqual({});
  });
});

describe('companyListFilterQuery', () => {
  it('sets and drops the filter keys, keeping the rest', () => {
    expect(
      companyListFilterQuery(
        { q: 'acme', district: 'd1', salesRep: 'r1' },
        { salesOrganization: ['org-1'], sellsForUs: ['no'] },
      ),
    ).toEqual({ q: 'acme', salesOrganisation: 'org-1', sellsForUs: 'no' });
  });

  it('answers undefined when the URL already matches', () => {
    expect(
      companyListFilterQuery(
        { q: 'acme', salesRep: 'r1', district: 'd1,d2' },
        { salesRep: ['r1'], district: ['d1', 'd2'] },
      ),
    ).toBeUndefined();
    expect(companyListFilterQuery({}, {})).toBeUndefined();
  });

  it('drops an invalid value the filters left out', () => {
    expect(
      companyListFilterQuery(
        { sellsForUs: 'maybe' },
        companyListFiltersFromQuery({ sellsForUs: 'maybe' }),
      ),
    ).toEqual({});
  });

  it('round-trips through the URL', () => {
    const filters = {
      district: ['d1'],
      salesRep: ['r1', 'r2'],
      salesOrganization: ['org-1', 'org-2'],
      sellsForUs: ['yes', 'no'],
    };
    const query = companyListFilterQuery({}, filters)!;
    expect(companyListFiltersFromQuery(query)).toEqual(filters);
  });
});
