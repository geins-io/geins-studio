// @vitest-environment node
/* eslint-disable import/order, import/first */
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { beforeEach, describe, it, expect, vi } from 'vitest';

const { queryAll, accountsQueryAll, list, showGlobalErrorToast } = vi.hoisted(
  () => ({
    queryAll: vi.fn(),
    accountsQueryAll: vi.fn(),
    list: vi.fn(),
    showGlobalErrorToast: vi.fn(),
  }),
);

mockNuxtImport('useGeinsRepository', () => () => ({
  customerApi: {
    salesRep: {
      queryAll,
      id: (repId: string) => ({
        accounts: { queryAll: () => accountsQueryAll(repId) },
      }),
    },
    salesOrganization: { list },
  },
}));
mockNuxtImport('useGeinsLog', () => () => ({ geinsLogError: vi.fn() }));
mockNuxtImport('useApiErrorToast', () => () => ({ showGlobalErrorToast }));

import { useCompanySalesFilters } from '../customers/useCompanySalesFilters';

const REP_ACCOUNTS: Record<string, string[]> = {
  r1: ['c1'],
  r2: ['c1', 'c3'],
};
const accounts = (repId: string) =>
  Promise.resolve((REP_ACCOUNTS[repId] ?? []).map((_id) => ({ _id })));
const apiError = { status: 500, type: 'SERVER_ERROR', url: '/x' };
const rep = (_id: string) => ({
  _id,
  displayName: `Rep ${_id}`,
  salesOrganizationName: 'North',
});
const ALL_REPS = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'].map(rep);
// What the organisation query answers: its active reps.
let organizationReps = ALL_REPS.slice(0, 2);

beforeEach(() => {
  vi.clearAllMocks();
  organizationReps = ALL_REPS.slice(0, 2);
  accountsQueryAll.mockImplementation(accounts);
  queryAll.mockImplementation((body?: { salesOrganizationIds?: string[] }) =>
    Promise.resolve(body?.salesOrganizationIds ? organizationReps : ALL_REPS),
  );
  list.mockResolvedValue([
    { _id: 'org-1', name: 'North' },
    { _id: 'org-2', name: 'East' },
  ]);
});

describe('useCompanySalesFilters', () => {
  it("loads a rep's companies once and caches them", async () => {
    const filters = useCompanySalesFilters();
    expect(filters.accountIds('salesRep', 'r2')).toBeUndefined();

    await expect(filters.load('salesRep', 'r2')).resolves.toBe(true);
    await filters.load('salesRep', 'r2');

    expect([...filters.accountIds('salesRep', 'r2')!]).toEqual(['c1', 'c3']);
    expect(accountsQueryAll).toHaveBeenCalledTimes(1);
  });

  it("unions the organisation's active reps and reuses their cache", async () => {
    const filters = useCompanySalesFilters();
    await filters.load('salesRep', 'r1');

    await expect(filters.load('salesOrganization', 'org-1')).resolves.toBe(
      true,
    );

    expect(queryAll).toHaveBeenCalledWith({
      salesOrganizationIds: ['org-1'],
      active: true,
    });
    expect([...filters.accountIds('salesOrganization', 'org-1')!]).toEqual([
      'c1',
      'c3',
    ]);
    expect(accountsQueryAll.mock.calls.map(([id]) => id)).toEqual(['r1', 'r2']);
  });

  it('reaches no company for an organisation without active reps', async () => {
    organizationReps = [];
    const filters = useCompanySalesFilters();
    await filters.load('salesOrganization', 'org-2');
    expect(filters.accountIds('salesOrganization', 'org-2')?.size).toBe(0);
  });

  it('answers false quietly for an id that is no rep or organisation', async () => {
    const filters = useCompanySalesFilters();

    await expect(filters.load('salesRep', 'gone')).resolves.toBe(false);
    await expect(filters.load('salesOrganization', 'gone')).resolves.toBe(
      false,
    );

    expect(accountsQueryAll).not.toHaveBeenCalled();
    expect(showGlobalErrorToast).not.toHaveBeenCalled();
    // The check reads each list once, shared with the filter's options.
    await filters.loadSalesRepOptions();
    expect(queryAll).toHaveBeenCalledTimes(1);
  });

  it('still loads when the list for the id check fails', async () => {
    queryAll.mockRejectedValueOnce(apiError);
    const filters = useCompanySalesFilters();
    await expect(filters.load('salesRep', 'r1')).resolves.toBe(true);
  });

  it('answers false, caches nothing and toasts once when calls fail', async () => {
    accountsQueryAll.mockImplementation(() => Promise.reject(apiError));
    const filters = useCompanySalesFilters();

    await expect(filters.load('salesOrganization', 'org-1')).resolves.toBe(
      false,
    );
    expect(filters.accountIds('salesOrganization', 'org-1')).toBeUndefined();
    expect(showGlobalErrorToast).toHaveBeenCalledExactlyOnceWith(apiError, {});

    accountsQueryAll.mockImplementation(accounts);
    await expect(filters.load('salesOrganization', 'org-1')).resolves.toBe(
      true,
    );
  });

  it('toasts once when the same pick is loaded again while it runs', async () => {
    accountsQueryAll.mockRejectedValue(apiError);
    const filters = useCompanySalesFilters();
    await expect(
      Promise.all([
        filters.load('salesRep', 'r1'),
        filters.load('salesRep', 'r1'),
      ]),
    ).resolves.toEqual([false, false]);
    expect(showGlobalErrorToast).toHaveBeenCalledTimes(1);

    // Settled, so picking it again tries again.
    accountsQueryAll.mockImplementation(accounts);
    await expect(filters.load('salesRep', 'r1')).resolves.toBe(true);
  });

  it('stops querying reps after the first failure', async () => {
    organizationReps = ALL_REPS;
    accountsQueryAll.mockImplementation((repId: string) =>
      repId === 'r1' ? Promise.reject(apiError) : accounts(repId),
    );
    const filters = useCompanySalesFilters();

    await filters.load('salesOrganization', 'org-1');

    // The four already running finish; none starts after r1 failed.
    expect(accountsQueryAll).toHaveBeenCalledTimes(4);
  });

  it('reads again after reset, and drops what an earlier load reads', async () => {
    let finish: () => void = () => {};
    accountsQueryAll.mockImplementationOnce(
      (repId: string) =>
        new Promise((resolve) => {
          finish = () => resolve(accounts(repId));
        }),
    );
    const filters = useCompanySalesFilters();
    const stale = filters.load('salesRep', 'r1');
    await vi.waitFor(() => expect(accountsQueryAll).toHaveBeenCalled());
    filters.reset();
    finish();
    await stale;
    expect(filters.accountIds('salesRep', 'r1')).toBeUndefined();

    await filters.load('salesRep', 'r1');
    expect([...filters.accountIds('salesRep', 'r1')!]).toEqual(['c1']);
    expect(accountsQueryAll).toHaveBeenCalledTimes(2);
  });

  it('builds the options from every rep and organisation', async () => {
    const filters = useCompanySalesFilters();

    await expect(filters.loadSalesRepOptions()).resolves.toContainEqual({
      value: 'r1',
      label: 'Rep r1 – North',
    });
    await expect(filters.loadSalesOrganizationOptions()).resolves.toEqual([
      { value: 'org-2', label: 'East' },
      { value: 'org-1', label: 'North' },
    ]);
    expect(queryAll).toHaveBeenCalledWith();
  });

  it('reads the options again after a failed read', async () => {
    list.mockRejectedValueOnce(apiError);
    const filters = useCompanySalesFilters();
    await expect(filters.loadSalesOrganizationOptions()).rejects.toBe(apiError);
    await expect(filters.loadSalesOrganizationOptions()).resolves.toHaveLength(
      2,
    );
  });
});
