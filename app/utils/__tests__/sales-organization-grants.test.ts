// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  addedSalesOrganizationGrants,
  coveredCompanies,
  districtCompanyCounts,
  grantedCompanyCount,
  namesWithRest,
  salesOrganizationAccessKey,
  salesOrganizationGrantSavePlan,
  salesOrganizationReachEmptyReason,
} from '../sales-organization-grants';

const company = (_id: string, salesDistrictId = '', active = true) => ({
  _id,
  salesDistrictId,
  active,
});

describe('salesOrganizationGrantSavePlan', () => {
  it('sends nothing while both lists are unchanged, order aside', () => {
    expect(
      salesOrganizationGrantSavePlan(
        { districtIds: ['d1', 'd2'], accountIds: ['a1'] },
        { districtIds: ['d2', 'd1'], accountIds: ['a1'] },
      ),
    ).toEqual({});
  });

  it('sends only the list that changed, as the whole list', () => {
    expect(
      salesOrganizationGrantSavePlan(
        { districtIds: ['d1'], accountIds: ['a1'] },
        { districtIds: ['d1'], accountIds: ['a1', 'a2'] },
      ),
    ).toEqual({ accountIds: ['a1', 'a2'] });
  });

  it('sends an emptied list as []', () => {
    expect(
      salesOrganizationGrantSavePlan(
        { districtIds: ['d1'], accountIds: [] },
        { districtIds: [], accountIds: [] },
      ),
    ).toEqual({ districtIds: [] });
  });
});

describe('addedSalesOrganizationGrants', () => {
  it('lists what the draft adds and ignores removals', () => {
    expect(
      addedSalesOrganizationGrants(
        { districtIds: ['d1'], accountIds: ['a1', 'a2'] },
        { districtIds: ['d2'], accountIds: ['a2', 'a3'] },
      ),
    ).toEqual({ districtIds: ['d2'], accountIds: ['a3'] });
  });

  it('is empty when only removing', () => {
    expect(
      addedSalesOrganizationGrants(
        { districtIds: ['d1'], accountIds: ['a1'] },
        { districtIds: [], accountIds: [] },
      ),
    ).toEqual({ districtIds: [], accountIds: [] });
  });
});

describe('coveredCompanies', () => {
  const companies = [
    company('a1', 'd1'),
    company('a2', 'd2'),
    company('a3'),
    company('a4', 'd1'),
    company('a5', 'd3'),
  ];

  it('names the companies a picked district gives and that district', () => {
    expect(
      coveredCompanies(['a1', 'a2', 'a3', 'a4'], ['d1'], companies),
    ).toEqual({ districtIds: ['d1'], accountIds: ['a1', 'a4'] });
  });

  it('lists each covering district once, in the order picked', () => {
    expect(
      coveredCompanies(
        ['a4', 'a2', 'a1', 'a5'],
        ['d3', 'd2', 'd1', 'd9'],
        companies,
      ),
    ).toEqual({
      districtIds: ['d3', 'd2', 'd1'],
      accountIds: ['a4', 'a2', 'a1', 'a5'],
    });
  });

  it('leaves out a picked district that covers none of the companies', () => {
    expect(coveredCompanies(['a2'], ['d1', 'd2'], companies)).toEqual({
      districtIds: ['d2'],
      accountIds: ['a2'],
    });
  });

  it('is empty when no picked company is in a picked district', () => {
    expect(coveredCompanies(['a2', 'a3'], ['d1'], companies)).toEqual({
      districtIds: [],
      accountIds: [],
    });
    expect(coveredCompanies(['a1'], [], companies)).toEqual({
      districtIds: [],
      accountIds: [],
    });
  });

  it('skips a company whose row is not loaded', () => {
    expect(coveredCompanies(['a9', 'a1'], ['d1'], companies)).toEqual({
      districtIds: ['d1'],
      accountIds: ['a1'],
    });
  });
});

describe('grantedCompanyCount', () => {
  const companies = [
    company('a1', 'd1'),
    company('a2', 'd1'),
    company('a3', 'd1', false),
    company('a4', 'd2'),
    company('a5'),
  ];

  it('counts active companies in the districts plus the direct ones, once each', () => {
    expect(
      grantedCompanyCount(
        { districtIds: ['d1'], accountIds: ['a2', 'a5'] },
        companies,
      ),
    ).toBe(3);
  });

  it('leaves out inactive companies, also granted directly', () => {
    expect(
      grantedCompanyCount({ districtIds: [], accountIds: ['a3'] }, companies),
    ).toBe(0);
  });

  it('is 0 with no grants', () => {
    expect(
      grantedCompanyCount({ districtIds: [], accountIds: [] }, companies),
    ).toBe(0);
  });
});

describe('districtCompanyCounts', () => {
  it('counts active companies per district', () => {
    const counts = districtCompanyCounts([
      company('a1', 'd1'),
      company('a2', 'd1'),
      company('a3', 'd1', false),
      company('a4'),
    ]);
    expect(counts.get('d1')).toBe(2);
    expect(counts.size).toBe(1);
  });
});

describe('salesOrganizationReachEmptyReason', () => {
  it('names an inactive organisation first, grants or not', () => {
    expect(
      salesOrganizationReachEmptyReason({ active: false, grantCount: 3 }),
    ).toBe('inactive');
  });

  it('names an active one without grants', () => {
    expect(
      salesOrganizationReachEmptyReason({ active: true, grantCount: 0 }),
    ).toBe('no_grants');
  });

  it('has no reason for an active one with grants: the list says', () => {
    expect(
      salesOrganizationReachEmptyReason({ active: true, grantCount: 1 }),
    ).toBeUndefined();
  });
});

describe('salesOrganizationAccessKey', () => {
  it('labels each way a company is reached', () => {
    expect(salesOrganizationAccessKey('direct')).toBe(
      'sales_organisations.access_direct',
    );
    expect(salesOrganizationAccessKey('district')).toBe(
      'sales_organisations.access_district',
    );
    expect(salesOrganizationAccessKey('both')).toBe(
      'sales_organisations.access_both',
    );
  });

  it('has no label for a value it does not know', () => {
    expect(salesOrganizationAccessKey('other')).toBeUndefined();
  });
});

describe('namesWithRest', () => {
  const more = (count: number) => `+${count} more`;

  it('ends the first 20 names with how many more there are', () => {
    const names = Array.from({ length: 20 }, (_, i) => `Company ${i + 1}`);
    const text = namesWithRest(names, 312, more);
    expect(text.startsWith('Company 1, Company 2, ')).toBe(true);
    expect(text.endsWith('Company 20, +292 more')).toBe(true);
  });

  it('is only the names when they are all there', () => {
    expect(namesWithRest(['Acme', 'Nord'], 2, more)).toBe('Acme, Nord');
  });
});
