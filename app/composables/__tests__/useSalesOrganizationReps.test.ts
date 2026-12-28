// @vitest-environment node
/* eslint-disable import/order, import/first */
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import type {
  SalesGrant,
  SalesRep,
  SalesRepCreate,
  SalesRepUpdate,
} from '#shared/types';

const { queryAll, create, update, remove, replaceDistricts, replaceAccounts } =
  vi.hoisted(() => ({
    queryAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    replaceDistricts: vi.fn(),
    replaceAccounts: vi.fn(),
  }));

mockNuxtImport('useGeinsRepository', () => () => ({
  customerApi: {
    salesRep: {
      queryAll,
      create,
      update,
      delete: remove,
      id: (repId: string) => ({
        districts: { replace: (ids: string[]) => replaceDistricts(repId, ids) },
        accounts: { replace: (ids: string[]) => replaceAccounts(repId, ids) },
      }),
    },
  },
}));
mockNuxtImport('useGeinsLog', () => () => ({ geinsLogError: vi.fn() }));

import { useSalesOrganizationReps } from '../customers/useSalesOrganizationReps';

const rep = (_id: string, overrides: Partial<SalesRep> = {}): SalesRep => ({
  _id,
  _type: 'geins.wholesale_sales_rep',
  salesOrganizationId: 'org-1',
  salesOrganizationName: 'North',
  displayName: `Rep ${_id}`,
  active: true,
  apiUsername: `${_id}.studio`,
  user: null,
  districts: [],
  accounts: [],
  ...overrides,
});

const grant = (_id: string, readOnly = false): SalesGrant => ({
  _id,
  _type: 'geins.wholesale_sales_grant',
  source: readOnly ? 'erp' : 'sonora',
  readOnly,
});

const setup = () => useSalesOrganizationReps({ salesOrganizationId: 'org-1' });

beforeEach(() => {
  vi.clearAllMocks();
  remove.mockResolvedValue(undefined);
  replaceDistricts.mockResolvedValue(undefined);
  replaceAccounts.mockResolvedValue(undefined);
  create.mockImplementation((body: SalesRepCreate) =>
    Promise.resolve(rep('new-1', { apiUsername: body.apiUsername ?? '' })),
  );
  update.mockImplementation((id: string, body: SalesRepUpdate) =>
    Promise.resolve(rep(id, { active: body.active ?? true })),
  );
});

describe('load', () => {
  it("reads the organisation's reps", async () => {
    queryAll.mockResolvedValueOnce([rep('a'), rep('b')]);
    const { entries, load, hasChanges } = setup();
    await load();
    expect(queryAll).toHaveBeenCalledWith({ salesOrganizationIds: ['org-1'] });
    expect(entries.value.map((e) => e.key)).toEqual(['a', 'b']);
    expect(hasChanges.value).toBe(false);
  });

  it('keeps drafts, removals and unsaved edits through a reload', async () => {
    queryAll.mockResolvedValue([rep('a'), rep('b')]);
    const { entries, load, addDraft, markForDeletion, visibleEntries } =
      setup();
    await load();
    entries.value[0]!.draft.active = false;
    markForDeletion('b');
    const key = addDraft({ apiUsername: 'x' });
    await load();
    expect(entries.value.map((e) => e.key)).toEqual(['a', 'b', key]);
    expect(entries.value[0]!.draft.active).toBe(false);
    expect(visibleEntries.value.map((e) => e.key)).toEqual(['a', key]);
  });

  it('counts as loaded only once a read succeeds', async () => {
    queryAll.mockRejectedValueOnce(new Error('down'));
    const { load, loaded } = setup();
    await load();
    expect(loaded.value).toBe(false);
    queryAll.mockResolvedValueOnce([]);
    await load();
    expect(loaded.value).toBe(true);
  });

  it('flags an error and keeps the entries when a page fails', async () => {
    queryAll.mockResolvedValueOnce([rep('a')]);
    const { entries, load, error } = setup();
    await load();
    queryAll.mockRejectedValueOnce(new Error('down'));
    await load();
    expect(error.value).toBe(true);
    expect(entries.value.map((e) => e.key)).toEqual(['a']);
  });
});

describe('save', () => {
  it('deletes, then updates, then creates, and settles every entry', async () => {
    queryAll.mockResolvedValue([rep('a'), rep('b')]);
    const { entries, load, addDraft, markForDeletion, save, hasChanges } =
      setup();
    await load();
    markForDeletion('a');
    entries.value[1]!.draft.active = false;
    const key = addDraft({ apiUsername: 'a.studio' });

    expect(await save()).toBe(true);
    expect(remove.mock.invocationCallOrder[0]).toBeLessThan(
      update.mock.invocationCallOrder[0]!,
    );
    expect(update.mock.invocationCallOrder[0]).toBeLessThan(
      create.mock.invocationCallOrder[0]!,
    );
    expect(update).toHaveBeenCalledWith('b', { active: false });
    expect(entries.value.map((e) => [e.key, e.saved?._id])).toEqual([
      ['b', 'b'],
      [key, 'new-1'],
    ]);
    expect(hasChanges.value).toBe(false);
  });

  it('keeps a failed change and saves the rest', async () => {
    queryAll.mockResolvedValue([rep('a'), rep('b')]);
    update.mockImplementation((id: string) =>
      id === 'a'
        ? Promise.reject(new Error('422'))
        : Promise.resolve(rep(id, { active: false })),
    );
    const { entries, load, save, hasChanges } = setup();
    await load();
    entries.value[0]!.draft.active = false;
    entries.value[1]!.draft.active = false;

    expect(await save()).toBe(false);
    expect(update).toHaveBeenCalledTimes(2);
    expect(entries.value[0]!.draft.active).toBe(false);
    expect(entries.value[0]!.saved?.active).toBe(true);
    expect(hasChanges.value).toBe(true);
  });

  it('drops a created draft when the response has no id, so a retry cannot create it twice', async () => {
    queryAll.mockResolvedValue([]);
    create.mockResolvedValueOnce(undefined);
    const { entries, load, addDraft, save } = setup();
    await load();
    addDraft({ apiUsername: 'x' });
    expect(await save()).toBe(true);
    expect(entries.value).toEqual([]);
  });

  it('sends nothing when nothing changed', async () => {
    queryAll.mockResolvedValue([rep('a')]);
    const { load, save } = setup();
    await load();
    expect(await save()).toBe(true);
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(replaceDistricts).not.toHaveBeenCalled();
    expect(replaceAccounts).not.toHaveBeenCalled();
  });
});

describe('awaitingInvite', () => {
  const storefront = (email: string) => ({ storefront: true, email });
  const emails = (reps: ReturnType<typeof setup>) =>
    reps.awaitingInvite.value.map((e) => e.saved?.user?._id);

  // One draft is created, the other's email is already a sales rep.
  const partlyFailedSave = async () => {
    const taken = new Set(['bo@example.com']);
    create.mockImplementation((body: SalesRepCreate) => {
      const email = body.user?._id ?? '';
      if (taken.has(email)) return Promise.reject(new Error('409'));
      return Promise.resolve(
        rep(email, {
          user: {
            _id: email,
            _type: 'geins.wholesale_sales_rep_user',
            firstName: '',
            lastName: '',
            phone: '',
          },
        }),
      );
    });
    const reps = setup();
    reps.addDraft(storefront('ada@example.com'));
    const failedKey = reps.addDraft(storefront('bo@example.com'));
    const succeeded = await reps.save();
    return { reps, failedKey, taken, succeeded };
  };

  it('keeps the created rep when the failed one is dropped, so a later save can name it', async () => {
    const { reps, failedKey, succeeded } = await partlyFailedSave();
    expect(succeeded).toBe(false);

    reps.removeDraft(failedKey);
    expect(reps.hasChanges.value).toBe(false);
    expect(emails(reps)).toEqual(['ada@example.com']);

    reps.settleInvites();
    expect(emails(reps)).toEqual([]);
  });

  it('counts both after a retry that works', async () => {
    const { reps, taken } = await partlyFailedSave();
    taken.clear();
    expect(await reps.save()).toBe(true);
    expect(emails(reps)).toEqual(['ada@example.com', 'bo@example.com']);
  });

  it('leaves out a rep whose invite is sent', async () => {
    const { reps, taken } = await partlyFailedSave();
    reps.settleInvites(reps.awaitingInvite.value[0]!.key);
    taken.clear();
    await reps.save();
    expect(emails(reps)).toEqual(['bo@example.com']);
  });
});

describe('save grants', () => {
  it("sends a new rep's grants after its create, to the new id", async () => {
    queryAll.mockResolvedValue([]);
    const { entries, load, addDraft, save } = setup();
    await load();
    const key = addDraft({ apiUsername: 'x' });
    entries.value[0]!.draft.districtIds = ['d1'];

    expect(await save()).toBe(true);
    expect(create.mock.calls[0]![0]).not.toHaveProperty('districtIds');
    expect(replaceDistricts).toHaveBeenCalledWith('new-1', ['d1']);
    expect(create.mock.invocationCallOrder[0]).toBeLessThan(
      replaceDistricts.mock.invocationCallOrder[0]!,
    );
    expect(replaceAccounts).not.toHaveBeenCalled();
    expect(entries.value[0]!.key).toBe(key);
    expect(entries.value[0]!.draft.districtIds).toEqual(['d1']);
  });

  it('sends only the changed list for a grants-only change, with no PATCH', async () => {
    queryAll.mockResolvedValue([rep('a', { districts: [grant('d1')] })]);
    const { entries, load, save } = setup();
    await load();
    entries.value[0]!.draft.accountIds = ['c1'];

    expect(await save()).toBe(true);
    expect(update).not.toHaveBeenCalled();
    expect(replaceDistricts).not.toHaveBeenCalled();
    expect(replaceAccounts).toHaveBeenCalledWith('a', ['c1']);
  });

  it('keeps a read-only grant in the PUT', async () => {
    queryAll.mockResolvedValue([
      rep('a', { accounts: [grant('c1', true), grant('c2')] }),
    ]);
    const { entries, load, save } = setup();
    await load();
    entries.value[0]!.draft.accountIds = [];

    expect(await save()).toBe(true);
    expect(replaceAccounts).toHaveBeenCalledWith('a', ['c1']);
  });

  it('keeps the change for a retry when a PUT fails', async () => {
    queryAll.mockResolvedValue([rep('a')]);
    replaceDistricts.mockRejectedValueOnce(new Error('422'));
    const { entries, load, save, hasChanges } = setup();
    await load();
    entries.value[0]!.draft.districtIds = ['d1'];

    expect(await save()).toBe(false);
    expect(entries.value[0]!.draft.districtIds).toEqual(['d1']);
    expect(hasChanges.value).toBe(true);
  });
});
