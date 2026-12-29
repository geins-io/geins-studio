// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type {
  CompanyBuyer,
  SalesGrant,
  SalesRep,
  SalesRepEntry,
  User,
} from '#shared/types';
import {
  emptySalesRepDraft,
  isEmptySalesRepDraft,
  isSalesRepEntryDirty,
  salesRepCreateBody,
  salesGrantedToLabel,
  salesGrantedToLabelKey,
  salesRepCompanyRows,
  salesRepDistrictRows,
  salesRepDraftFrom,
  salesRepDraftFromPerson,
  salesRepDetailsFromStudioUser,
  salesRepDraftFromStudioUser,
  salesRepDraftIssues,
  salesRepDraftName,
  salesRepEmail,
  salesRepGrantList,
  salesRepGrantUpdate,
  salesRepHasLogin,
  salesRepInviteBlock,
  salesRepPeople,
  salesRepPersonPicks,
  salesRepReachEmptyReason,
  salesRepSavePlan,
  salesRepsToInvite,
  salesRepStudioOptions,
  salesRepStudioPicks,
  salesRepTakenEmails,
  salesRepTakenStudioUsers,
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

const grant = (
  _id: string,
  overrides: Partial<SalesGrant> = {},
): SalesGrant => ({
  _id,
  _type: 'geins.wholesale_sales_grant',
  source: 'sonora',
  readOnly: false,
  ...overrides,
});

const studioOnly = () =>
  rep({ user: null, apiUsername: 'ada.studio', displayName: 'ada.studio' });

const studioUser = (
  _id: string,
  apiUserType: User['apiUserType'] = 'personal',
): User => ({ _id, _type: 'user', name: _id, apiUserType });

const studioEntry = (
  key: string,
  apiUsername: string,
  extra: Partial<SalesRepEntry> = {},
): SalesRepEntry => ({
  key,
  draft: emptySalesRepDraft({ apiUsername }),
  ...extra,
});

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
      districtIds: [],
      accountIds: [],
    });
  });

  it("takes the rep's own grants, read-only ones included", () => {
    const draft = salesRepDraftFrom(
      rep({
        districts: [grant('d-1'), grant('d-2', { readOnly: true })],
        accounts: [grant('c-1')],
      }),
    );
    expect(draft.districtIds).toEqual(['d-1', 'd-2']);
    expect(draft.accountIds).toEqual(['c-1']);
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

  it("refuses another rep's email on a new rep, whatever its case", () => {
    const takenEmails = new Set(['ada@example.com']);
    const draft = { ...storefront, email: ' Ada@Example.com ' };
    expect(salesRepDraftIssues(draft, { isNew: true, takenEmails })).toEqual([
      { path: 'email', code: 'taken' },
    ]);
    expect(salesRepDraftIssues(draft, { isNew: false, takenEmails })).toEqual(
      [],
    );
    expect(
      salesRepDraftIssues(
        { ...draft, storefront: false, apiUsername: 'ada.studio' },
        { isNew: true, takenEmails },
      ),
    ).toEqual([]);
  });
});

describe('salesRepDraftName', () => {
  it("takes the storefront login's name, as typed", () => {
    const saved = rep();
    const draft = { ...salesRepDraftFrom(saved), firstName: 'Augusta' };
    expect(salesRepDraftName({ saved, draft }, 'Bo Ek')).toBe(
      'Augusta Lovelace',
    );
  });

  it("follows the Studio user without one: the API's name until another is picked", () => {
    const saved = studioOnly();
    const draft = salesRepDraftFrom(saved);
    expect(salesRepDraftName({ saved, draft }, 'Ada')).toBe('ada.studio');
    expect(
      salesRepDraftName(
        { saved, draft: { ...draft, apiUsername: 'bo' } },
        'Bo Ek',
      ),
    ).toBe('Bo Ek');
    expect(
      salesRepDraftName({ saved, draft: { ...draft, apiUsername: '' } }, ''),
    ).toBe('ada.studio');
  });

  it('is empty for a new rep with nothing filled in', () => {
    expect(
      salesRepDraftName(
        { draft: emptySalesRepDraft({ storefront: true }) },
        '',
      ),
    ).toBe('');
  });
});

describe('salesRepEmail', () => {
  const users: User[] = [
    { ...studioUser('ada'), email: 'ada@studio.se' },
    { ...studioUser('bo'), email: null },
  ];
  const email = (start: Partial<SalesRepDraft>, list = users) =>
    salesRepEmail(emptySalesRepDraft(start), list);

  it("is the storefront login's when there is one", () => {
    const draft = { storefront: true, email: ' ada@example.com ' };
    expect(email({ ...draft, apiUsername: 'ada' })).toBe('ada@example.com');
  });

  it("is the Studio user's otherwise, once the users are in", () => {
    expect(email({ apiUsername: 'ada' })).toBe('ada@studio.se');
    expect(email({ apiUsername: 'ada' }, [])).toBe('');
    expect(email({ apiUsername: 'bo' })).toBe('');
  });

  it('shows what a draft has so far', () => {
    expect(email({ storefront: true })).toBe('');
    expect(email({ storefront: true, apiUsername: 'ada' })).toBe(
      'ada@studio.se',
    );
    // Typed before the storefront login was switched off: it won't be saved.
    expect(email({ email: 'typed@example.com' })).toBe('');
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

  it('counts a picked district or company as filled in', () => {
    expect(
      isEmptySalesRepDraft(emptySalesRepDraft({ districtIds: ['d-1'] })),
    ).toBe(false);
    expect(
      isEmptySalesRepDraft(emptySalesRepDraft({ accountIds: ['c-1'] })),
    ).toBe(false);
  });
});

describe('salesRepGrantList', () => {
  it('keeps every read-only grant, each id once', () => {
    const saved = [
      grant('d-1'),
      grant('d-2', { readOnly: true, source: 'monitor' }),
    ];
    expect(salesRepGrantList(saved, ['d-3', 'd-3'])).toEqual(['d-3', 'd-2']);
    expect(salesRepGrantList(saved, ['d-2', 'd-3'])).toEqual(['d-2', 'd-3']);
  });

  it('is the draft as it is without saved grants', () => {
    expect(salesRepGrantList(undefined, ['d-1'])).toEqual(['d-1']);
  });
});

describe('salesRepGrantUpdate', () => {
  const saved = rep({
    districts: [grant('d-1'), grant('d-2', { readOnly: true })],
    accounts: [grant('c-1')],
  });

  it('sends nothing when no list changed, whatever the order', () => {
    const draft = salesRepDraftFrom(saved);
    expect(
      salesRepGrantUpdate(saved, {
        ...draft,
        districtIds: ['d-2', 'd-1'],
      }),
    ).toBeNull();
  });

  it('sends only the list that changed, keeping read-only grants', () => {
    const draft = salesRepDraftFrom(saved);
    expect(
      salesRepGrantUpdate(saved, { ...draft, districtIds: ['d-3'] }),
    ).toEqual({ districtIds: ['d-3', 'd-2'] });
    expect(salesRepGrantUpdate(saved, { ...draft, accountIds: [] })).toEqual({
      accountIds: [],
    });
  });

  it("doesn't count a dropped read-only grant as a change", () => {
    const draft = salesRepDraftFrom(saved);
    expect(
      salesRepGrantUpdate(saved, { ...draft, districtIds: ['d-1'] }),
    ).toBeNull();
  });

  it("sends a new rep's lists after its create, only those with grants", () => {
    const draft = emptySalesRepDraft({ apiUsername: 'a', accountIds: ['c-1'] });
    expect(salesRepGrantUpdate(undefined, draft)).toEqual({
      accountIds: ['c-1'],
    });
    expect(
      salesRepGrantUpdate(undefined, emptySalesRepDraft({ apiUsername: 'a' })),
    ).toBeNull();
  });

  it('makes a rep with changed grants an update, and a new one a create', () => {
    const changed: SalesRepEntry = {
      key: saved._id,
      saved,
      draft: { ...salesRepDraftFrom(saved), accountIds: ['c-1', 'c-2'] },
    };
    const created: SalesRepEntry = {
      key: 'draft-1',
      draft: emptySalesRepDraft({ apiUsername: 'a', districtIds: ['d-1'] }),
    };
    expect(isSalesRepEntryDirty(changed)).toBe(true);
    const plan = salesRepSavePlan([changed, created]);
    expect(plan.updates).toEqual([changed]);
    expect(plan.creates).toEqual([created]);
    // Create takes no grants; they follow it as a PUT.
    expect(salesRepCreateBody(created.draft, 'org-1')).not.toHaveProperty(
      'districtIds',
    );
    expect(salesRepGrantUpdate(undefined, created.draft)).toEqual({
      districtIds: ['d-1'],
    });
  });
});

describe('salesRepDistrictRows', () => {
  const districts = [
    { _id: 'd-1', name: 'North', accountCount: 3 },
    { _id: 'd-2', name: 'South', accountCount: 0 },
    { _id: 'd-3', name: 'West', accountCount: 7 },
    { _id: 'd-4', name: 'East', accountCount: 1 },
  ];

  it("merges the organisation's districts with the rep's own", () => {
    const rows = salesRepDistrictRows(
      districts,
      [grant('d-1')],
      [grant('d-3', { readOnly: true, source: 'monitor' })],
      ['d-2', 'd-3'],
    );
    expect(
      rows.map(({ _id, checked, fromOrganization, locked, source }) => ({
        _id,
        checked,
        fromOrganization,
        locked,
        source,
      })),
    ).toEqual([
      {
        _id: 'd-1',
        checked: true,
        fromOrganization: true,
        locked: false,
        source: '',
      },
      {
        _id: 'd-2',
        checked: true,
        fromOrganization: false,
        locked: false,
        source: '',
      },
      {
        _id: 'd-3',
        checked: true,
        fromOrganization: false,
        locked: true,
        source: 'monitor',
      },
      {
        _id: 'd-4',
        checked: false,
        fromOrganization: false,
        locked: false,
        source: '',
      },
    ]);
    expect(rows[2]).toMatchObject({ name: 'West', accountCount: 7 });
  });

  it('says who holds each, and nobody for an unticked one', () => {
    const rows = salesRepDistrictRows(
      districts,
      [grant('d-1'), grant('d-2')],
      [grant('d-3', { readOnly: true, source: 'monitor' })],
      ['d-2'],
    );
    expect(rows.map((row) => row.grantedTo)).toEqual([
      'organization',
      'both',
      'salesRep',
      undefined,
    ]);
  });
});

describe('salesRepCompanyRows', () => {
  it("lists the organisation's companies first, then the rep's own, each once", () => {
    const rows = salesRepCompanyRows(
      [grant('c-1'), grant('c-2')],
      [grant('c-4', { readOnly: true, source: 'monitor' })],
      ['c-3', 'c-2'],
    );
    expect(
      rows.map(({ _id, fromOrganization, locked, source }) => ({
        _id,
        fromOrganization,
        locked,
        source,
      })),
    ).toEqual([
      { _id: 'c-1', fromOrganization: true, locked: false, source: '' },
      { _id: 'c-2', fromOrganization: true, locked: false, source: '' },
      { _id: 'c-3', fromOrganization: false, locked: false, source: '' },
      { _id: 'c-4', fromOrganization: false, locked: true, source: 'monitor' },
    ]);
  });

  it('says who holds each: the organisation, the rep or both', () => {
    const rows = salesRepCompanyRows(
      [grant('c-1'), grant('c-2'), grant('c-5')],
      [
        grant('c-4', { readOnly: true, source: 'monitor' }),
        grant('c-5', { readOnly: true, source: 'monitor' }),
      ],
      ['c-3', 'c-2'],
    );
    expect(rows.map((row) => [row._id, row.grantedTo])).toEqual([
      ['c-1', 'organization'],
      ['c-2', 'both'],
      ['c-5', 'both'],
      ['c-3', 'salesRep'],
      ['c-4', 'salesRep'],
    ]);
  });

  it('is empty without grants', () => {
    expect(salesRepCompanyRows(undefined, undefined, [])).toEqual([]);
  });
});

describe('salesRepTakenStudioUsers', () => {
  it("adds this page's reps and drafts to those taken elsewhere", () => {
    const taken = salesRepTakenStudioUsers(new Set(['dee']), [
      studioEntry('rep-1', 'ada', { saved: rep({ apiUsername: 'ada' }) }),
      studioEntry('draft-1', 'bo'),
      studioEntry('draft-2', ''),
    ]);
    expect([...taken]).toEqual(['dee', 'ada', 'bo']);
  });

  it('frees the user of a rep marked for deletion', () => {
    const taken = salesRepTakenStudioUsers(new Set(), [
      studioEntry('rep-1', 'ada', { markedForDeletion: true }),
    ]);
    expect(taken.size).toBe(0);
  });
});

describe('salesRepStudioOptions', () => {
  const users = [
    ...['ada', 'bo', 'cy', 'dee'].map((id) => studioUser(id)),
    studioUser('robot', 'api'),
  ];
  // Every option's value, with the ones that can't be picked in brackets.
  const values = (entries: SalesRepEntry[], current: SalesRepEntry) =>
    salesRepStudioOptions(
      users,
      new Set(['dee']),
      current,
      entries,
      'Taken',
    ).map((option) => (option.disabled ? `(${option.value})` : option.value));

  it('disables the users other reps have, saying why', () => {
    const mine = studioEntry('draft-1', 'ada');
    const other = studioEntry('draft-2', 'bo');
    expect(values([mine, other], mine)).toEqual(['ada', '(bo)', 'cy', '(dee)']);
    expect(
      salesRepStudioOptions(users, new Set(['dee']), mine, [mine], 'Taken').at(
        -1,
      ),
    ).toEqual({ label: 'dee', value: 'dee', disabled: true, note: 'Taken' });
  });

  it('labels a user with name and email, once each', () => {
    const label = (user: User) => {
      const mine = studioEntry('draft-1', '');
      return salesRepStudioOptions([user], new Set(), mine, [mine], 'Taken')[0]
        ?.label;
    };
    const ada = {
      ...studioUser('ada'),
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
    };
    expect(label(ada)).toBe('Ada Lovelace – ada@example.com');
    expect(label({ ...ada, email: null })).toBe('Ada Lovelace');
    expect(label({ ...studioUser('bo@north.se'), email: 'bo@north.se' })).toBe(
      'bo@north.se',
    );
  });

  it('frees the user of a rep marked for deletion', () => {
    const mine = studioEntry('draft-1', '');
    const removed = studioEntry('rep-2', 'bo', { markedForDeletion: true });
    expect(values([mine, removed], mine)).toEqual(['ada', 'bo', 'cy', '(dee)']);
  });

  it("disables the rep's own saved user once another draft has taken it", () => {
    const mine = studioEntry('rep-1', '', {
      saved: rep({ _id: 'rep-1', apiUsername: 'ada' }),
    });
    const other = studioEntry('draft-2', 'ada');
    expect(values([mine, other], mine)).toEqual(['(ada)', 'bo', 'cy', '(dee)']);
  });

  it("always lists the rep's own saved user, even an API user or one gone from the list", () => {
    const own = (apiUsername: string) => {
      const mine = studioEntry('rep-1', apiUsername, {
        saved: rep({ _id: 'rep-1', apiUsername }),
      });
      return values([mine], mine);
    };
    expect(own('ada')).toEqual(['ada', 'bo', 'cy', '(dee)']);
    expect(own('robot')).toEqual(['ada', 'bo', 'cy', '(dee)', 'robot']);
    expect(own('gone')).toEqual(['ada', 'bo', 'cy', '(dee)', 'gone']);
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

describe('salesRepPersonPicks', () => {
  it("keys each person by lowercase email, with no name when there's none", () => {
    const person = { firstName: '', lastName: '', phone: '', taken: true };
    expect(
      salesRepPersonPicks([{ ...person, email: 'Ada@Example.com' }]),
    ).toEqual([
      {
        key: 'ada@example.com',
        name: '',
        email: 'Ada@Example.com',
        taken: true,
      },
    ]);
  });
});

describe('salesRepStudioPicks', () => {
  it('offers personal users, marking those who are a rep already', () => {
    const users: User[] = [
      {
        ...studioUser('ada'),
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
      },
      { ...studioUser('bo'), email: null },
      studioUser('robot', 'api'),
      studioUser('cy'),
      studioUser('dee'),
    ];
    const taken = salesRepTakenStudioUsers(new Set(['bo']), [
      studioEntry('draft-1', 'cy'),
      studioEntry('rep-1', 'dee', { markedForDeletion: true }),
    ]);
    expect(salesRepStudioPicks(users, taken)).toEqual([
      {
        key: 'ada',
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        taken: false,
      },
      { key: 'bo', name: 'bo', email: '', taken: true },
      { key: 'cy', name: 'cy', email: '', taken: true },
      { key: 'dee', name: 'dee', email: '', taken: false },
    ]);
  });
});

describe('salesRepDraftFromStudioUser', () => {
  it('starts an active draft that works in Studio only and can be saved', () => {
    const draft = emptySalesRepDraft(salesRepDraftFromStudioUser('ada'));
    expect(salesRepDraftIssues(draft, { isNew: true })).toEqual([]);
    expect(salesRepCreateBody(draft, 'org-1')).toEqual({
      salesOrganizationId: 'org-1',
      apiUsername: 'ada',
    });
  });
});

describe('salesRepDetailsFromStudioUser', () => {
  const blank = { firstName: '', lastName: '', email: '', phone: '' };
  const ada: User = {
    ...studioUser('ada'),
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phoneNumber: '+46 70 000 00 00',
  };
  const adaDetails = {
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '+46 70 000 00 00',
  };
  const bo: User = { ...studioUser('bo'), firstName: 'Bo', email: null };

  it('fills blank fields, with nothing for what Studio lacks', () => {
    expect(salesRepDetailsFromStudioUser(blank, ada)).toEqual(adaDetails);
    expect(salesRepDetailsFromStudioUser(blank, bo)).toEqual({
      ...blank,
      firstName: 'Bo',
    });
  });

  it('keeps what is typed and fills the rest', () => {
    const typed = { ...blank, phone: '08-123' };
    expect(salesRepDetailsFromStudioUser(typed, ada)).toEqual({
      ...adaDetails,
      phone: '08-123',
    });
  });

  it('follows another pick where the first user’s details are untouched', () => {
    expect(salesRepDetailsFromStudioUser(adaDetails, bo, ada)).toEqual({
      ...blank,
      firstName: 'Bo',
    });
    const edited = { ...adaDetails, lastName: 'King' };
    expect(salesRepDetailsFromStudioUser(edited, bo, ada)).toEqual({
      ...blank,
      firstName: 'Bo',
      lastName: 'King',
    });
    expect(salesRepDetailsFromStudioUser(adaDetails, bo)).toEqual(adaDetails);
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
      districtIds: [],
      accountIds: [],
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

describe('salesRepReachEmptyReason', () => {
  it('says an unsaved rep has no list yet, whatever else is off', () => {
    expect(salesRepReachEmptyReason(undefined, false)).toBe('unsaved');
  });

  it('puts an inactive rep before an inactive organisation', () => {
    expect(salesRepReachEmptyReason({ active: false }, false)).toBe(
      'rep_inactive',
    );
    expect(salesRepReachEmptyReason({ active: true }, false)).toBe(
      'organization_inactive',
    );
  });

  it('asks for grants when both are active', () => {
    expect(salesRepReachEmptyReason({ active: true }, true)).toBe('no_grants');
  });
});

describe('salesGrantedToLabelKey', () => {
  it('labels every holder the API answers', () => {
    expect(salesGrantedToLabelKey('salesRep')).toBe('sales_rep');
    expect(salesGrantedToLabelKey('organization')).toBe(
      'sales_organisations.granted_to_organization',
    );
    expect(salesGrantedToLabelKey('both')).toBe(
      'sales_organisations.granted_to_both',
    );
  });

  it('has no label for a value it does not know', () => {
    expect(salesGrantedToLabelKey('region')).toBeUndefined();
    expect(salesGrantedToLabelKey('toString')).toBeUndefined();
  });
});

describe('salesGrantedToLabel', () => {
  const t = (key: string) => `t:${key}`;

  it('translates a holder, and shows nobody as a dash', () => {
    expect(salesGrantedToLabel('salesRep', t)).toBe('t:sales_rep');
    expect(salesGrantedToLabel(undefined, t)).toBe('–');
  });

  it('shows a value it does not know as it is', () => {
    expect(salesGrantedToLabel('region', t)).toBe('region');
  });
});
