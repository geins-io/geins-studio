// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { QuotationOwner, SalesCoverageRep, SalesRep } from '#shared/types';
import {
  quotationOwnerOptions,
  quotationOwnerRequest,
  quotationOwnerText,
  quotationRepOwnerOptions,
  salesRepOwnerId,
  savedQuotationOwnerRequest,
} from '../quotation-owner';

const reps = [
  { _id: 'johan@acme.se', name: 'Johan Berg' },
  { _id: 'lisa@acme.se', name: 'Lisa Ek' },
];

// A user owner has its username as _id; a free-text owner has only a name
const owner = (_id: string, name: string): QuotationOwner => ({
  _id,
  _type: 'owner',
  name,
  firstName: '',
  lastName: '',
  phone: '',
});

const linked = owner('lisa@acme.se', 'Lisa Ek');
const freeText = owner('', 'Maja Holm');
const none = owner('', '');

describe('quotationOwnerOptions', () => {
  it('adds a linked owner who is not one of the reps', () => {
    const outside = owner('anna@acme.se', 'Anna Lund');
    expect(quotationOwnerOptions(reps, outside)).toEqual([
      ...reps,
      { _id: 'anna@acme.se', name: 'Anna Lund' },
    ]);
  });

  it('keeps the reps as they are for a rep, a free-text owner or none', () => {
    expect(quotationOwnerOptions(reps, linked)).toBe(reps);
    expect(quotationOwnerOptions(reps, freeText)).toBe(reps);
    expect(quotationOwnerOptions(reps, none)).toBe(reps);
    expect(quotationOwnerOptions(reps, undefined)).toBe(reps);
  });
});

describe('quotationOwnerText', () => {
  it("shows a rep's current name over a stale snapshot", () => {
    const stale = { ...linked, name: 'Lisa Eklund' };
    expect(quotationOwnerText(stale, reps)).toBe('Lisa Ek');
  });

  it('shows the snapshot name for a free-text owner', () => {
    expect(quotationOwnerText(freeText, reps)).toBe('Maja Holm');
  });

  it('is empty with no owner', () => {
    expect(quotationOwnerText(undefined, reps)).toBe('');
    expect(quotationOwnerText(none, reps)).toBe('');
  });
});

describe('savedQuotationOwnerRequest', () => {
  it('sends only the id for a linked owner', () => {
    expect(savedQuotationOwnerRequest(linked)).toEqual({
      ownerId: 'lisa@acme.se',
      ownerName: undefined,
    });
  });

  it('sends only the name for a free-text owner', () => {
    expect(savedQuotationOwnerRequest(freeText)).toEqual({
      ownerId: undefined,
      ownerName: 'Maja Holm',
    });
  });

  it('sends neither with no owner', () => {
    expect(savedQuotationOwnerRequest(none)).toEqual({
      ownerId: undefined,
      ownerName: undefined,
    });
  });
});

describe('quotationOwnerRequest', () => {
  it('sends the id for an exact rep name, in any case', () => {
    expect(quotationOwnerRequest('  johan berg ', reps)).toEqual({
      ownerId: 'johan@acme.se',
      ownerName: undefined,
    });
  });

  it('sends other text, trimmed, as a free-text name', () => {
    expect(quotationOwnerRequest(' Johan ', reps)).toEqual({
      ownerId: undefined,
      ownerName: 'Johan',
    });
  });

  it('sends neither for blank text', () => {
    expect(quotationOwnerRequest('  ', reps)).toEqual({
      ownerId: undefined,
      ownerName: undefined,
    });
    expect(quotationOwnerRequest(null, reps, linked)).toEqual({
      ownerId: undefined,
      ownerName: undefined,
    });
  });

  it('keeps the saved owner while the text is unchanged', () => {
    expect(quotationOwnerRequest('Lisa Ek', reps, linked)).toEqual({
      ownerId: 'lisa@acme.se',
      ownerName: undefined,
    });
    expect(quotationOwnerRequest('Maja Holm', reps, freeText)).toEqual({
      ownerId: undefined,
      ownerName: 'Maja Holm',
    });
  });

  it('keeps a saved rep over another rep with the same name', () => {
    const twins = [
      { _id: 'lisa.e@acme.se', name: 'Lisa Ek' },
      { _id: 'lisa@acme.se', name: 'Lisa Ek' },
    ];
    expect(quotationOwnerRequest('Lisa Ek', twins, linked).ownerId).toBe(
      'lisa@acme.se',
    );
  });

  it('keeps a free-text owner that shares a rep name', () => {
    const named = owner('', 'Johan Berg');
    expect(quotationOwnerRequest('Johan Berg', reps, named)).toEqual({
      ownerId: undefined,
      ownerName: 'Johan Berg',
    });
  });

  it('keeps a linked owner who is not a rep', () => {
    const outside = owner('anna@acme.se', 'Anna Lund');
    const options = quotationOwnerOptions(reps, outside);
    expect(quotationOwnerRequest('Anna Lund', options, outside)).toEqual({
      ownerId: 'anna@acme.se',
      ownerName: undefined,
    });
  });

  it('sends a picked rep over a namesake rep or the saved owner', () => {
    const twins = [
      { _id: 'lisa.e@acme.se', name: 'Lisa Ek' },
      { _id: 'lisa@acme.se', name: 'Lisa Ek' },
    ];
    expect(
      quotationOwnerRequest('Lisa Ek', twins, undefined, twins[1]).ownerId,
    ).toBe('lisa@acme.se');
    expect(
      quotationOwnerRequest('Lisa Ek', twins, linked, twins[0]).ownerId,
    ).toBe('lisa.e@acme.se');
  });

  it('links a free-text owner to the rep picked under its name', () => {
    const named = owner('', 'Johan Berg');
    expect(quotationOwnerRequest('Johan Berg', reps, named, reps[0])).toEqual({
      ownerId: 'johan@acme.se',
      ownerName: undefined,
    });
  });

  it('ignores a pick once the text no longer shows it', () => {
    expect(quotationOwnerRequest('Johan B', reps, undefined, reps[0])).toEqual({
      ownerId: undefined,
      ownerName: 'Johan B',
    });
  });

  it('switches between a rep and a free-text name', () => {
    expect(quotationOwnerRequest('Maja Holm', reps, linked)).toEqual({
      ownerId: undefined,
      ownerName: 'Maja Holm',
    });
    expect(quotationOwnerRequest('Johan Berg', reps, freeText)).toEqual({
      ownerId: 'johan@acme.se',
      ownerName: undefined,
    });
  });
});

const salesRep = (
  _id: string,
  overrides: Partial<SalesRep> = {},
): SalesRep => ({
  _id,
  _type: 'salesRep',
  salesOrganizationId: '7',
  salesOrganizationName: 'Nordic Agents AB',
  displayName: '',
  active: true,
  apiUsername: '',
  user: null,
  districts: [],
  accounts: [],
  ...overrides,
});

const portalUser = (email: string) => ({
  _id: email,
  _type: 'user',
  firstName: '',
  lastName: '',
  phone: '',
});

const covered = (
  _id: string,
  displayName: string,
  salesOrganizationName = 'Nordic Agents AB',
): SalesCoverageRep => ({
  _id,
  _type: 'salesRep',
  displayName,
  salesOrganizationId: '7',
  salesOrganizationName,
  access: 'district',
  grantedTo: 'organization',
});

describe('salesRepOwnerId', () => {
  it('is the API username first', () => {
    expect(
      salesRepOwnerId(
        salesRep('1', {
          apiUsername: 'anna.api',
          user: portalUser('anna@acme.se'),
        }),
      ),
    ).toBe('anna.api');
  });

  it("is the Sales Portal user's email without an API username", () => {
    expect(
      salesRepOwnerId(salesRep('1', { user: portalUser('anna@acme.se') })),
    ).toBe('anna@acme.se');
  });

  it('is undefined with neither', () => {
    expect(salesRepOwnerId(salesRep('1'))).toBeUndefined();
  });
});

describe('quotationRepOwnerOptions', () => {
  const reps = [
    salesRep('12', { apiUsername: 'anna.api', displayName: 'Anna B' }),
    salesRep('3', { user: portalUser('erik@partner.no') }),
    salesRep('5', { active: false, apiUsername: 'old.rep' }),
    salesRep('8'),
  ];

  it('offers covered reps under their owner id, with their organisation', () => {
    expect(
      quotationRepOwnerOptions(
        [covered('12', 'Anna Berg'), covered('3', 'Erik Lund', 'Fjord AS')],
        reps,
      ),
    ).toEqual([
      {
        _id: 'anna.api',
        name: 'Anna Berg',
        organizationName: 'Nordic Agents AB',
      },
      {
        _id: 'erik@partner.no',
        name: 'Erik Lund',
        organizationName: 'Fjord AS',
      },
    ]);
  });

  it('leaves out reps that are inactive, unknown or without an owner id', () => {
    expect(
      quotationRepOwnerOptions(
        [
          covered('5', 'Old Rep'),
          covered('99', 'Ghost'),
          covered('8', 'No Login'),
        ],
        reps,
      ),
    ).toEqual([]);
  });

  it('only offers reps the company is covered by', () => {
    expect(quotationRepOwnerOptions([], reps)).toEqual([]);
  });

  it("falls back to the rep's own name, then its owner id", () => {
    expect(
      quotationRepOwnerOptions([covered('12', ''), covered('3', '')], reps).map(
        (option) => option.name,
      ),
    ).toEqual(['Anna B', 'erik@partner.no']);
  });

  it('maps a picked rep to its owner id', () => {
    const options = quotationRepOwnerOptions([covered('3', 'Erik Lund')], reps);
    expect(quotationOwnerRequest('Erik Lund', options)).toEqual({
      ownerId: 'erik@partner.no',
      ownerName: undefined,
    });
  });

  it('keeps a saved rep owner who no longer reaches the company', () => {
    const options = quotationRepOwnerOptions(
      [covered('12', 'Anna Berg')],
      reps,
    );
    const gone = owner('erik@partner.no', 'Erik Lund');
    expect(quotationOwnerOptions(options, gone)).toEqual([
      ...options,
      { _id: 'erik@partner.no', name: 'Erik Lund' },
    ]);
    expect(quotationOwnerText(gone, quotationOwnerOptions(options, gone))).toBe(
      'Erik Lund',
    );
  });
});
