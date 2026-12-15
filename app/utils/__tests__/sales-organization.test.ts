// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  salesOrganizationDeleteCheck,
  salesOrganizationFromCompany,
  salesOrganizationUpdateBody,
} from '../sales-organization';

describe('salesOrganizationDeleteCheck', () => {
  it('blocks the delete while the organisation has reps', () => {
    expect(
      salesOrganizationDeleteCheck(
        { type: 'external', active: true },
        { salesRepCount: 2, internalCount: 1 },
      ),
    ).toEqual({ blocked: true, canDeactivate: true, lastInternal: false });
  });

  it('offers no deactivate for an inactive organisation with reps', () => {
    expect(
      salesOrganizationDeleteCheck(
        { type: 'external', active: false },
        { salesRepCount: 1, internalCount: 1 },
      ).canDeactivate,
    ).toBe(false);
  });

  it('allows deleting the last internal team without reps, with a warning', () => {
    expect(
      salesOrganizationDeleteCheck(
        { type: 'internal', active: true },
        { salesRepCount: 0, internalCount: 1 },
      ),
    ).toEqual({ blocked: false, canDeactivate: false, lastInternal: true });
  });

  it('does not warn while another internal team is left', () => {
    expect(
      salesOrganizationDeleteCheck(
        { type: 'internal', active: true },
        { salesRepCount: 0, internalCount: 2 },
      ).lastInternal,
    ).toBe(false);
  });
});

describe('salesOrganizationUpdateBody', () => {
  const base = {
    name: ' Fjord Agentur ',
    type: 'external' as const,
    linkCompany: true,
    accountId: 'co-1',
    tags: ['Agent'],
  };

  it('never sends the type, and trims the name', () => {
    const body = salesOrganizationUpdateBody(base, {
      active: true,
      savedAccountId: 'co-1',
    });
    expect(body).not.toHaveProperty('type');
    expect(body.name).toBe('Fjord Agentur');
  });

  it('leaves accountId out while the link is unchanged', () => {
    expect(
      salesOrganizationUpdateBody(base, {
        active: true,
        savedAccountId: 'co-1',
      }),
    ).not.toHaveProperty('accountId');
  });

  it('sends the new company when the link changed', () => {
    expect(
      salesOrganizationUpdateBody(
        { ...base, accountId: 'co-2' },
        { active: true, savedAccountId: 'co-1' },
      ).accountId,
    ).toBe('co-2');
  });

  it("sends '' when the switch is turned off", () => {
    expect(
      salesOrganizationUpdateBody(
        { ...base, linkCompany: false },
        { active: true, savedAccountId: 'co-1' },
      ).accountId,
    ).toBe('');
  });

  it('sends no link for an internal team', () => {
    const body = salesOrganizationUpdateBody(
      { ...base, type: 'internal' },
      { active: false, savedAccountId: '' },
    );
    expect(body).not.toHaveProperty('accountId');
    expect(body.active).toBe(false);
  });

  it('sends the whole tag list, empty included', () => {
    expect(
      salesOrganizationUpdateBody(
        { ...base, tags: [] },
        { active: true, savedAccountId: 'co-1' },
      ).tags,
    ).toEqual([]);
  });

  it('trims the tags and drops empty and repeated ones', () => {
    expect(
      salesOrganizationUpdateBody(
        { ...base, tags: ['Agent', 'Agent ', ' ', 'Nordic'] },
        { active: true, savedAccountId: 'co-1' },
      ).tags,
    ).toEqual(['Agent', 'Nordic']);
  });
});

describe('salesOrganizationFromCompany', () => {
  it('names an external organisation after the company and links it', () => {
    expect(
      salesOrganizationFromCompany({ _id: 'co-1', name: 'Fjord Trading' }),
    ).toEqual({ name: 'Fjord Trading', type: 'external', accountId: 'co-1' });
  });

  it('treats an empty salesOrganizationId as not linked', () => {
    expect(
      salesOrganizationFromCompany({
        _id: 'co-1',
        name: 'Fjord Trading',
        salesOrganizationId: '',
      })?.accountId,
    ).toBe('co-1');
  });

  it('starts a plain organisation for a missing company', () => {
    expect(salesOrganizationFromCompany(null)).toBeUndefined();
    expect(salesOrganizationFromCompany(undefined)).toBeUndefined();
  });

  it('starts a plain organisation for a company that already is one', () => {
    expect(
      salesOrganizationFromCompany({
        _id: 'co-1',
        name: 'Fjord Trading',
        salesOrganizationId: 'org-1',
      }),
    ).toBeUndefined();
  });
});
