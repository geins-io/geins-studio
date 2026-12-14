// @vitest-environment node
/* eslint-disable import/order, import/first */
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import type { SalesRep, SalesRepCreate, SalesRepUpdate } from '#shared/types';

const { query, create, update, remove } = vi.hoisted(() => ({
  query: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}));

mockNuxtImport('useGeinsRepository', () => () => ({
  customerApi: { salesRep: { query, create, update, delete: remove } },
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

const page = (items: SalesRep[], hasNextPage = false) => ({
  items,
  page: 1,
  pageSize: 1000,
  totalCount: items.length,
  totalPages: 1,
  hasNextPage,
  hasPreviousPage: false,
});

const setup = () => useSalesOrganizationReps({ salesOrganizationId: 'org-1' });

beforeEach(() => {
  vi.clearAllMocks();
  remove.mockResolvedValue(undefined);
  create.mockImplementation((body: SalesRepCreate) =>
    Promise.resolve(rep('new-1', { apiUsername: body.apiUsername ?? '' })),
  );
  update.mockImplementation((id: string, body: SalesRepUpdate) =>
    Promise.resolve(rep(id, { active: body.active ?? true })),
  );
});

describe('load', () => {
  it('reads every page for the organisation', async () => {
    query
      .mockResolvedValueOnce(page([rep('a')], true))
      .mockResolvedValueOnce(page([rep('b')]));
    const { entries, load, hasChanges } = setup();
    await load();
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1]![0]).toMatchObject({
      salesOrganizationIds: ['org-1'],
      page: 2,
    });
    expect(entries.value.map((e) => e.key)).toEqual(['a', 'b']);
    expect(hasChanges.value).toBe(false);
  });

  it('keeps drafts, removals and unsaved edits through a reload', async () => {
    query.mockResolvedValue(page([rep('a'), rep('b')]));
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

  it('flags an error and keeps the entries when a page fails', async () => {
    query.mockResolvedValueOnce(page([rep('a')]));
    const { entries, load, error } = setup();
    await load();
    query.mockRejectedValueOnce(new Error('down'));
    await load();
    expect(error.value).toBe(true);
    expect(entries.value.map((e) => e.key)).toEqual(['a']);
  });
});

describe('save', () => {
  it('deletes, then updates, then creates, and settles every entry', async () => {
    query.mockResolvedValue(page([rep('a'), rep('b')]));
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
    query.mockResolvedValue(page([rep('a'), rep('b')]));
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
    query.mockResolvedValue(page([]));
    create.mockResolvedValueOnce(undefined);
    const { entries, load, addDraft, save } = setup();
    await load();
    addDraft({ apiUsername: 'x' });
    expect(await save()).toBe(true);
    expect(entries.value).toEqual([]);
  });

  it('sends nothing when nothing changed', async () => {
    query.mockResolvedValue(page([rep('a')]));
    const { load, save } = setup();
    await load();
    expect(await save()).toBe(true);
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});
