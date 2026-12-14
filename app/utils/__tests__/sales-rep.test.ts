// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { SalesRep, SalesRepEntry } from '#shared/types';
import {
  emptySalesRepDraft,
  isSalesRepEntryDirty,
  salesRepCreateBody,
  salesRepDraftFrom,
  salesRepSavePlan,
  salesRepUpdateBody,
} from '../sales-rep';

const rep = (overrides: Partial<SalesRep> = {}): SalesRep => ({
  _id: 'rep-1',
  _type: 'geins.wholesale_sales_rep',
  salesOrganizationId: 'org-1',
  salesOrganizationName: 'North',
  displayName: 'Ada Lovelace',
  active: true,
  apiUsername: '',
  user: {
    _id: 'ada@example.com',
    _type: 'geins.wholesale_sales_rep_user',
    firstName: 'Ada',
    lastName: 'Lovelace',
    phone: '',
  },
  districts: [],
  accounts: [],
  ...overrides,
});

const studioOnly = () =>
  rep({ user: null, apiUsername: 'ada.studio', displayName: 'ada.studio' });

describe('salesRepDraftFrom', () => {
  it('reads the storefront login from the Sales Portal user', () => {
    expect(salesRepDraftFrom(rep())).toEqual({
      active: true,
      storefront: true,
      email: 'ada@example.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      phone: '',
      apiUsername: '',
    });
  });

  it('has no storefront login and empty details without a user', () => {
    expect(salesRepDraftFrom(studioOnly())).toMatchObject({
      storefront: false,
      email: '',
      firstName: '',
      apiUsername: 'ada.studio',
    });
  });
});

describe('salesRepCreateBody', () => {
  it('sends the user, trimmed, with a storefront login', () => {
    const draft = emptySalesRepDraft({
      storefront: true,
      email: ' ada@example.com ',
      firstName: ' Ada',
      lastName: 'Lovelace ',
      phone: '',
    });
    expect(salesRepCreateBody(draft, 'org-1')).toEqual({
      salesOrganizationId: 'org-1',
      user: {
        _id: 'ada@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        phone: '',
      },
    });
  });

  it('leaves the user out without a storefront login', () => {
    const draft = emptySalesRepDraft({
      email: 'ada@example.com',
      firstName: 'Ada',
      apiUsername: 'ada.studio',
    });
    expect(salesRepCreateBody(draft, 'org-1')).toEqual({
      salesOrganizationId: 'org-1',
      apiUsername: 'ada.studio',
    });
  });

  it('sends active only when off', () => {
    const on = salesRepCreateBody(
      emptySalesRepDraft({ apiUsername: 'a' }),
      'org-1',
    );
    const off = salesRepCreateBody(
      emptySalesRepDraft({ apiUsername: 'a', active: false }),
      'org-1',
    );
    expect(on).not.toHaveProperty('active');
    expect(off.active).toBe(false);
  });
});

describe('salesRepUpdateBody', () => {
  it('is null when nothing changed', () => {
    const saved = rep();
    expect(salesRepUpdateBody(saved, salesRepDraftFrom(saved))).toBeNull();
  });

  it('ignores whitespace-only edits', () => {
    const saved = rep();
    const draft = { ...salesRepDraftFrom(saved), firstName: 'Ada ' };
    expect(salesRepUpdateBody(saved, draft)).toBeNull();
  });

  it('sends the names and phone together when one changes', () => {
    const saved = rep();
    const draft = { ...salesRepDraftFrom(saved), phone: '+46 70 000 00 00' };
    expect(salesRepUpdateBody(saved, draft)).toEqual({
      user: {
        firstName: 'Ada',
        lastName: 'Lovelace',
        phone: '+46 70 000 00 00',
      },
    });
  });

  it('sends no user for a rep without one', () => {
    const saved = studioOnly();
    const draft = { ...salesRepDraftFrom(saved), firstName: 'Ada' };
    expect(salesRepUpdateBody(saved, draft)).toBeNull();
  });

  it('sends active only when it changed', () => {
    const saved = rep();
    const draft = { ...salesRepDraftFrom(saved), active: false };
    expect(salesRepUpdateBody(saved, draft)).toEqual({ active: false });
  });

  it('sends an empty API username to remove the Studio user', () => {
    const saved = rep({ apiUsername: 'ada.studio' });
    const draft = { ...salesRepDraftFrom(saved), apiUsername: '' };
    expect(salesRepUpdateBody(saved, draft)).toEqual({ apiUsername: '' });
  });
});

describe('salesRepSavePlan', () => {
  const entry = (overrides: Partial<SalesRepEntry> = {}): SalesRepEntry => {
    const saved = rep();
    return {
      key: saved._id,
      saved,
      draft: salesRepDraftFrom(saved),
      ...overrides,
    };
  };

  it('sorts entries into deletes, creates and updates, leaving clean ones out', () => {
    const clean = entry({ key: 'clean' });
    const removed = entry({ key: 'removed', markedForDeletion: true });
    const draft = {
      key: 'draft-1',
      draft: emptySalesRepDraft({ apiUsername: 'a' }),
    };
    const changed = entry({ key: 'changed' });
    changed.draft = { ...changed.draft, active: false };

    const plan = salesRepSavePlan([clean, removed, draft, changed]);
    expect(plan.deletes.map((e) => e.key)).toEqual(['removed']);
    expect(plan.creates.map((e) => e.key)).toEqual(['draft-1']);
    expect(plan.updates.map((e) => e.key)).toEqual(['changed']);
  });

  it('counts a draft and a removal as changes, a clean rep as none', () => {
    expect(isSalesRepEntryDirty(entry())).toBe(false);
    expect(isSalesRepEntryDirty(entry({ markedForDeletion: true }))).toBe(true);
    expect(
      isSalesRepEntryDirty({ key: 'draft-1', draft: emptySalesRepDraft() }),
    ).toBe(true);
  });
});
