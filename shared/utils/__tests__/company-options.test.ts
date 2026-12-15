// @vitest-environment node
import { describe, it, expect } from 'vitest';
import type { CustomerCompanySummary } from '#shared/types';
import {
  companyOptionMarking,
  companyOptionMeta,
  companyOptionsFrom,
  filterCompanyOptions,
  matchesCompanySearch,
} from '../company-options';

const company = (
  _id: string,
  fields: Partial<CustomerCompanySummary> = {},
): CustomerCompanySummary => ({
  _id,
  _type: 'geins.wholesale_account_summary',
  name: `Company ${_id}`,
  externalId: '',
  active: true,
  salesDistrictId: '',
  salesDistrictName: '',
  ...fields,
});

const NO_DISTRICT = 'No district';
const FALLBACK = 'Sales organisation';

describe('companyOptionsFrom', () => {
  it('names each sales organisation and leaves other companies as they are', () => {
    const plain = company('c1');
    const options = companyOptionsFrom(
      [plain, company('c2', { salesOrganizationId: 'org-1' })],
      [{ _id: 'org-1', name: 'Acme Partners' }],
    );
    expect(options[0]).toBe(plain);
    expect(options[1]?.salesOrganizationName).toBe('Acme Partners');
  });

  it('leaves the name out for an organisation that is not in the list', () => {
    const [option] = companyOptionsFrom(
      [company('c1', { salesOrganizationId: 'org-9' })],
      [],
    );
    expect(option?.salesOrganizationId).toBe('org-9');
    expect(option?.salesOrganizationName).toBeUndefined();
  });
});

describe('matchesCompanySearch', () => {
  const acme = company('c1', { name: 'Acme Tools', externalId: 'K-10042' });

  it('matches the name or the customer number, ignoring case and spaces', () => {
    expect(matchesCompanySearch(acme, 'acme')).toBe(true);
    expect(matchesCompanySearch(acme, '  TOOLS ')).toBe(true);
    expect(matchesCompanySearch(acme, 'k-100')).toBe(true);
    expect(matchesCompanySearch(acme, 'Nordic')).toBe(false);
  });

  it('matches everything on a blank term', () => {
    expect(matchesCompanySearch(acme, '')).toBe(true);
    expect(matchesCompanySearch(acme, '   ')).toBe(true);
    expect(matchesCompanySearch(acme)).toBe(true);
  });

  it('does not match on the district', () => {
    const placed = company('c2', { salesDistrictName: 'North' });
    expect(matchesCompanySearch(placed, 'north')).toBe(false);
  });
});

describe('filterCompanyOptions', () => {
  const options = [
    company('c1', { name: 'Acme', salesDistrictId: 'd1' }),
    company('c2', { name: 'Beta', externalId: 'ACM-2' }),
    company('c3', { name: 'Gamma' }),
  ];
  const ids = (list: CustomerCompanySummary[]) => list.map((c) => c._id);

  it('keeps every company without a filter', () => {
    expect(ids(filterCompanyOptions(options))).toEqual(['c1', 'c2', 'c3']);
  });

  it('keeps only companies in no district', () => {
    expect(
      ids(filterCompanyOptions(options, { inNoSalesDistrict: true })),
    ).toEqual(['c2', 'c3']);
  });

  it('combines the search with the no-district filter', () => {
    expect(ids(filterCompanyOptions(options, { search: 'acm' }))).toEqual([
      'c1',
      'c2',
    ]);
    expect(
      ids(
        filterCompanyOptions(options, {
          search: 'acm',
          inNoSalesDistrict: true,
        }),
      ),
    ).toEqual(['c2']);
  });
});

describe('companyOptionMeta', () => {
  it('reads "{customer number} · {district}"', () => {
    expect(
      companyOptionMeta(
        company('c1', {
          externalId: '10042',
          salesDistrictId: 'd1',
          salesDistrictName: 'North',
        }),
        NO_DISTRICT,
      ),
    ).toBe('10042 · North');
  });

  it('says so for a company in no district', () => {
    expect(
      companyOptionMeta(company('c1', { externalId: '10042' }), NO_DISTRICT),
    ).toBe('10042 · No district');
  });

  it('leaves out a missing customer number', () => {
    expect(
      companyOptionMeta(company('c1', { salesDistrictName: 'North' }), 'x'),
    ).toBe('North');
    expect(companyOptionMeta(company('c1'), NO_DISTRICT)).toBe(NO_DISTRICT);
  });

  it('falls back to the district id when its name is missing', () => {
    expect(
      companyOptionMeta(company('c1', { salesDistrictId: 'd1' }), NO_DISTRICT),
    ).toBe('d1');
  });
});

describe('companyOptionMarking', () => {
  it('names the organisation a company is', () => {
    expect(
      companyOptionMarking(
        { salesOrganizationId: 'org-1', salesOrganizationName: 'Acme' },
        FALLBACK,
      ),
    ).toBe('Acme');
  });

  it('falls back when the organisation name is unknown', () => {
    expect(
      companyOptionMarking({ salesOrganizationId: 'org-1' }, FALLBACK),
    ).toBe(FALLBACK);
  });

  it('marks no other company', () => {
    expect(companyOptionMarking({}, FALLBACK)).toBeUndefined();
    expect(
      companyOptionMarking({ salesOrganizationId: '' }, FALLBACK),
    ).toBeUndefined();
  });
});
