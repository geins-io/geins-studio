// @vitest-environment node
/* eslint-disable import/order, import/first */
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import type { SalesRepEntry } from '#shared/types';

const { listUsers, queryAll } = vi.hoisted(() => ({
  listUsers: vi.fn(),
  queryAll: vi.fn(),
}));

mockNuxtImport('useGeinsRepository', () => () => ({
  userApi: { list: listUsers },
  customerApi: { salesRep: { queryAll } },
}));
mockNuxtImport('useGeinsLog', () => () => ({ geinsLogError: vi.fn() }));
mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }));

import { useSalesRepStudioUsers } from '../customers/useSalesRepStudioUsers';

const user = (_id: string) => ({
  _id,
  _type: 'user',
  name: _id,
  apiUserType: 'personal',
});
const entry = (apiUsername = ''): SalesRepEntry => ({
  key: 'draft-1',
  draft: emptySalesRepDraft({ apiUsername }),
});
const setup = () => useSalesRepStudioUsers({ salesOrganizationId: 'org-1' });
type StudioUsers = ReturnType<typeof setup>;
const free = (studioUsers: StudioUsers, current = entry()) =>
  studioUsers
    .optionsFor(current, [current])
    .filter((option) => !option.disabled)
    .map((option) => option.value);

beforeEach(() => {
  vi.clearAllMocks();
  listUsers.mockResolvedValue([user('ada'), user('bo')]);
  queryAll.mockResolvedValue([
    { salesOrganizationId: 'org-2', apiUsername: 'bo' },
    { salesOrganizationId: 'org-1', apiUsername: 'ada' },
  ]);
});

describe('useSalesRepStudioUsers', () => {
  it("offers nobody but the rep's own user until the other reps are read", async () => {
    let answer: (reps: unknown[]) => void = () => {};
    queryAll.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const studioUsers = setup();
    await studioUsers.loadUsers();
    const loading = studioUsers.load();

    expect(free(studioUsers)).toEqual([]);
    expect(free(studioUsers, entry('ada'))).toEqual(['ada']);

    answer([{ salesOrganizationId: 'org-2', apiUsername: 'bo' }]);
    await loading;
    expect(free(studioUsers)).toEqual(['ada']);
  });

  it('reads the users once for the table and the picker, the reps only for picking', async () => {
    const studioUsers = setup();
    await studioUsers.loadUsers();
    expect(queryAll).not.toHaveBeenCalled();

    await studioUsers.load();
    await studioUsers.load();
    expect(listUsers).toHaveBeenCalledTimes(1);
    expect(queryAll).toHaveBeenCalledTimes(1);
    expect(studioUsers.picksFor([]).map((pick) => pick.taken)).toEqual([
      false,
      true,
    ]);
  });

  it('retries only what failed', async () => {
    queryAll.mockRejectedValueOnce(new Error('down'));
    const studioUsers = setup();
    await studioUsers.load();
    expect(studioUsers.error.value).toBe(true);
    expect(studioUsers.loading.value).toBe(false);

    await studioUsers.load();
    expect(studioUsers.error.value).toBe(false);
    expect(listUsers).toHaveBeenCalledTimes(1);
    expect(queryAll).toHaveBeenCalledTimes(2);
    expect(free(studioUsers)).toEqual(['ada']);
  });

  it("takes the emails of other organisations' reps and of the other entries", async () => {
    queryAll.mockResolvedValue([
      {
        salesOrganizationId: 'org-2',
        apiUsername: '',
        user: { _id: 'Cy@Example.com' },
      },
      { salesOrganizationId: 'org-2', apiUsername: 'bo', user: null },
      // This organisation's come from the entries, which know who's removed.
      {
        salesOrganizationId: 'org-1',
        apiUsername: '',
        user: { _id: 'gone@example.com' },
      },
    ]);
    const draft = (key: string, email: string): SalesRepEntry => ({
      key,
      draft: emptySalesRepDraft({ storefront: true, email }),
    });
    const entries = [
      draft('draft-1', 'ada@example.com'),
      draft('draft-2', 'di@example.com'),
    ];
    const studioUsers = setup();
    await studioUsers.loadTaken();
    expect(listUsers).not.toHaveBeenCalled();

    expect([...studioUsers.takenEmails(entries)]).toEqual([
      'cy@example.com',
      'ada@example.com',
      'di@example.com',
    ]);
    expect([...studioUsers.takenEmails(entries, 'draft-1')]).toEqual([
      'cy@example.com',
      'di@example.com',
    ]);
  });

  it('reads the other reps again on request, and keeps the last answer if that fails', async () => {
    const cy = {
      salesOrganizationId: 'org-2',
      apiUsername: '',
      user: { _id: 'cy@example.com' },
    };
    queryAll.mockResolvedValue([cy]);
    const studioUsers = setup();
    await studioUsers.loadTaken();
    await studioUsers.loadTaken();
    expect(queryAll).toHaveBeenCalledTimes(1);

    queryAll.mockRejectedValueOnce(new Error('down'));
    await studioUsers.loadTaken({ again: true });
    expect([...studioUsers.takenEmails([])]).toEqual(['cy@example.com']);

    queryAll.mockResolvedValue([]);
    await studioUsers.loadTaken({ again: true });
    expect(studioUsers.takenEmails([]).size).toBe(0);
  });
});
