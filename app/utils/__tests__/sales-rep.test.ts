// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type {
  CompanyBuyer,
  SalesRep,
  SalesRepEntry,
  User,
} from '#shared/types';
import {
  emptySalesRepDraft,
  filterSalesRepPeople,
  isEmptySalesRepDraft,
  isSalesRepEntryDirty,
  salesRepCreateBody,
  salesRepDraftFrom,
  salesRepDraftFromPerson,
  salesRepDraftIssues,
  salesRepHasLogin,
  salesRepInviteBlock,
  salesRepPeople,
  salesRepSavePlan,
  salesRepsToInvite,
  salesRepStudioOptions,
  salesRepStudioUsers,
  salesRepTakenEmails,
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

describe('salesRepDraftIssues', () => {
  const storefront = emptySalesRepDraft({
    storefront: true,
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
  });

  it('accepts a complete new rep with a storefront login', () => {
    expect(salesRepDraftIssues(storefront, { isNew: true })).toEqual([]);
  });

  it('needs at least one login', () => {
    const draft = emptySalesRepDraft();
    expect(salesRepHasLogin(draft)).toBe(false);
    expect(salesRepDraftIssues(draft, { isNew: true })).toEqual([
      { path: 'logins', code: 'none' },
    ]);
    expect(
      salesRepDraftIssues(emptySalesRepDraft({ apiUsername: 'ada.studio' }), {
        isNew: true,
      }),
    ).toEqual([]);
  });

  it('asks for names and a valid email only with a storefront login', () => {
    const draft = { ...storefront, firstName: ' ', email: 'ada@' };
    expect(salesRepDraftIssues(draft, { isNew: true })).toEqual([
      { path: 'firstName', code: 'required' },
      { path: 'email', code: 'invalid' },
    ]);
    expect(
      salesRepDraftIssues(
        { ...draft, storefront: false, apiUsername: 'ada.studio' },
        { isNew: true },
      ),
    ).toEqual([]);
  });

  it("leaves a saved rep's email alone: it can no longer change", () => {
    expect(
      salesRepDraftIssues({ ...storefront, email: '' }, { isNew: false }),
    ).toEqual([]);
  });
});

describe('isEmptySalesRepDraft', () => {
  it('ignores the switches but not a picked Studio user', () => {
    expect(isEmptySalesRepDraft(emptySalesRepDraft({ storefront: true }))).toBe(
      true,
    );
    expect(isEmptySalesRepDraft(emptySalesRepDraft({ apiUsername: 'a' }))).toBe(
      false,
    );
  });
});

describe('salesRepStudioUsers', () => {
  const user = (_id: string, apiUserType: User['apiUserType']): User => ({
    _id,
    _type: 'user',
    name: _id,
    apiUserType,
  });
  const users = [
    user('free', 'personal'),
    user('taken', 'personal'),
    user('robot', 'api'),
    user('own', 'api'),
  ];

  it("offers free personal users plus the rep's own", () => {
    expect(
      salesRepStudioUsers(users, new Set(['taken', 'own']), 'own').map(
        (u) => u._id,
      ),
    ).toEqual(['free', 'own']);
  });
});

describe('salesRepStudioOptions', () => {
  const user = (_id: string, apiUserType: User['apiUserType']): User => ({
    _id,
    _type: 'user',
    name: _id,
    apiUserType,
  });
  const users = ['ada', 'bo', 'cy', 'dee'].map((id) => user(id, 'personal'));
  const entry = (
    key: string,
    apiUsername: string,
    extra: Partial<SalesRepEntry> = {},
  ): SalesRepEntry => ({
    key,
    draft: emptySalesRepDraft({ apiUsername }),
    ...extra,
  });
  const values = (entries: SalesRepEntry[], current: SalesRepEntry) =>
    salesRepStudioOptions(
      users,
      new Set(['dee']),
      current,
      entries,
      (u) => u.name,
    ).map((option) => option.value);

  it("leaves out users other entries have, but not the rep's own pick", () => {
    const mine = entry('draft-1', 'ada');
    const other = entry('draft-2', 'bo');
    expect(values([mine, other], mine)).toEqual(['ada', 'cy']);
  });

  it('frees the user of a rep marked for deletion', () => {
    const mine = entry('draft-1', '');
    const removed = entry('rep-2', 'bo', { markedForDeletion: true });
    expect(values([mine, removed], mine)).toEqual(['ada', 'bo', 'cy']);
  });

  it("drops the rep's own saved user once another draft has taken it", () => {
    const mine = entry('rep-1', '', {
      saved: rep({ _id: 'rep-1', apiUsername: 'ada' }),
    });
    const other = entry('draft-2', 'ada');
    expect(values([mine, other], mine)).toEqual(['bo', 'cy']);
  });

  it("keeps the rep's own saved user, even one gone from the list", () => {
    const mine = entry('rep-1', 'gone', {
      saved: rep({ _id: 'rep-1', apiUsername: 'gone' }),
    });
    expect(values([mine], mine)).toEqual(['ada', 'bo', 'cy', 'gone']);
  });
});

describe('salesRepTakenEmails', () => {
  it("takes reps' and drafts' storefront emails, lowercase", () => {
    const saved = rep({
      user: { ...rep().user!, _id: 'Ada@Example.com' },
    });
    const taken = salesRepTakenEmails([
      { key: saved._id, saved, draft: salesRepDraftFrom(saved) },
      {
        key: 'draft-1',
        draft: emptySalesRepDraft({
          storefront: true,
          email: ' Bo@Example.com ',
        }),
      },
    ]);
    expect([...taken]).toEqual(['ada@example.com', 'bo@example.com']);
  });

  it('leaves out a rep marked for deletion and a draft without a storefront login', () => {
    const saved = rep();
    const taken = salesRepTakenEmails([
      {
        key: saved._id,
        saved,
        draft: salesRepDraftFrom(saved),
        markedForDeletion: true,
      },
      {
        key: 'draft-1',
        draft: emptySalesRepDraft({
          email: 'cy@example.com',
          apiUsername: 'cy',
        }),
      },
    ]);
    expect(taken.size).toBe(0);
  });
});

describe('salesRepPeople', () => {
  const buyer = (overrides: Partial<CompanyBuyer> = {}): CompanyBuyer => ({
    _id: 'ada@example.com',
    _type: 'geins.wholesale_buyer',
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    ...overrides,
  });

  it('offers every buyer, marking those whose email is taken', () => {
    const people = salesRepPeople(
      [
        buyer(),
        buyer({
          _id: 'bo@example.com',
          email: 'Bo@Example.com',
          firstName: 'Bo',
          phone: ' 070-123 ',
        }),
      ],
      new Set(['bo@example.com']),
    );
    expect(people).toEqual([
      {
        email: 'ada@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        phone: '',
        taken: false,
      },
      {
        email: 'Bo@Example.com',
        firstName: 'Bo',
        lastName: 'Lovelace',
        phone: '070-123',
        taken: true,
      },
    ]);
  });

  it('falls back to the id for the email, and offers each email once', () => {
    const people = salesRepPeople(
      [
        buyer({ _id: 'cy@example.com', email: undefined }),
        buyer({ _id: 'other-id', email: 'CY@example.com' }),
      ],
      new Set(),
    );
    expect(people.map((p) => p.email)).toEqual(['cy@example.com']);
  });

  it('leaves out a buyer with no email and no id', () => {
    expect(salesRepPeople([buyer({ _id: '', email: ' ' })], new Set())).toEqual(
      [],
    );
  });
});

describe('filterSalesRepPeople', () => {
  const people = salesRepPeople(
    [
      {
        _id: 'ada@example.com',
        _type: 'geins.wholesale_buyer',
        firstName: 'Ada',
        lastName: 'Lovelace',
      },
      {
        _id: 'bo@north.se',
        _type: 'geins.wholesale_buyer',
        firstName: 'Bo',
        lastName: 'Ek',
      },
    ],
    new Set(),
  );

  it('matches the full name or the email, case ignored', () => {
    expect(
      filterSalesRepPeople(people, 'ada love').map((p) => p.email),
    ).toEqual(['ada@example.com']);
    expect(filterSalesRepPeople(people, ' NORTH ').map((p) => p.email)).toEqual(
      ['bo@north.se'],
    );
  });

  it('keeps everyone for an empty search', () => {
    expect(filterSalesRepPeople(people, '  ')).toHaveLength(2);
  });
});

describe('salesRepDraftFromPerson', () => {
  it('starts a draft with the storefront login and no Studio user', () => {
    const draft = emptySalesRepDraft(
      salesRepDraftFromPerson({
        email: 'Ada@Example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        phone: '070-123',
        taken: false,
      }),
    );
    expect(draft).toEqual({
      active: true,
      storefront: true,
      email: 'Ada@Example.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      phone: '070-123',
      apiUsername: '',
    });
    expect(salesRepDraftIssues(draft, { isNew: true })).toEqual([]);
    expect(salesRepCreateBody(draft, 'org-1').user?._id).toBe(
      'Ada@Example.com',
    );
  });
});

describe('salesRepInviteBlock', () => {
  const draft = salesRepDraftFrom(rep());

  it('lets an active rep in an active organisation get an invite', () => {
    expect(salesRepInviteBlock(rep(), draft, true)).toBeNull();
  });

  it('blocks a rep switched off, saved or only on screen', () => {
    expect(salesRepInviteBlock(rep(), { ...draft, active: false }, true)).toBe(
      'inactive',
    );
    expect(
      salesRepInviteBlock(
        rep({ active: false }),
        { ...draft, active: false },
        true,
      ),
    ).toBe('inactive');
  });

  it('waits for Save when an inactive rep is switched on', () => {
    expect(salesRepInviteBlock(rep({ active: false }), draft, true)).toBe(
      'activation_unsaved',
    );
  });

  it('blocks a rep of an inactive organisation', () => {
    expect(salesRepInviteBlock(rep(), draft, false)).toBe(
      'organization_inactive',
    );
  });
});

describe('salesRepsToInvite', () => {
  const entry = (
    overrides: Partial<SalesRep> = {},
    personEmail?: string,
  ): SalesRepEntry => {
    const saved = rep(overrides);
    return {
      key: `draft-${saved._id}`,
      saved,
      draft: salesRepDraftFrom(saved),
      ...(personEmail !== undefined && { personEmail }),
    };
  };
  const keysOf = (entries: SalesRepEntry[]) =>
    new Set(entries.map((e) => e.key));

  it('counts active reps created with a storefront login', () => {
    const entries = [
      entry({ _id: 'a' }),
      entry({ _id: 'b', active: false }),
      entry({ _id: 'c', user: null, apiUsername: 'c.studio' }),
    ];
    expect(
      salesRepsToInvite(entries, keysOf(entries)).map((e) => e.saved?._id),
    ).toEqual(['a']);
  });

  it('leaves out reps that were saved before: switched back on, they keep their password', () => {
    const created = entry({ _id: 'a' });
    const reactivated = { ...entry({ _id: 'b' }), key: 'b' };
    expect(
      salesRepsToInvite([reactivated, created], keysOf([created])),
    ).toEqual([created]);
  });

  it("leaves out the linked company's people: they keep their password", () => {
    const person = entry({}, 'ADA@example.com ');
    expect(salesRepsToInvite([person], keysOf([person]))).toEqual([]);
  });

  it("counts a person's draft whose email was changed to someone else's", () => {
    const changed = entry({}, 'grace@example.com');
    expect(salesRepsToInvite([changed], keysOf([changed]))).toHaveLength(1);
  });

  it('leaves out a draft the create never confirmed', () => {
    const draft = { key: 'draft-x', draft: emptySalesRepDraft() };
    expect(salesRepsToInvite([draft], keysOf([draft]))).toEqual([]);
  });
});
