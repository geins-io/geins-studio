// @vitest-environment node
/* eslint-disable import/order, import/first */
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import type { SalesGrant } from '#shared/types';

const { replaceDistricts, replaceAccounts, id } = vi.hoisted(() => {
  const replaceDistricts = vi.fn();
  const replaceAccounts = vi.fn();
  return {
    replaceDistricts,
    replaceAccounts,
    id: vi.fn(() => ({ grants: { replaceDistricts, replaceAccounts } })),
  };
});

mockNuxtImport('useGeinsRepository', () => () => ({
  customerApi: { salesOrganization: { id } },
}));
mockNuxtImport('useGeinsLog', () => () => ({ geinsLogError: vi.fn() }));

import { useSalesOrganizationGrants } from '../customers/useSalesOrganizationGrants';

const grant = (_id: string): SalesGrant => ({
  _id,
  _type: 'geins.wholesale_sales_grant',
  source: 'sonora',
  readOnly: false,
});
const organization = (districtIds: string[], accountIds: string[]) => ({
  districts: districtIds.map(grant),
  accounts: accountIds.map(grant),
});

// The page tells the user what failed, so no call raises the global toast.
const quiet = { suppressErrorToast: true };

const setup = () =>
  useSalesOrganizationGrants({ salesOrganizationId: () => 'org-1' });

beforeEach(() => {
  vi.clearAllMocks();
  replaceDistricts.mockResolvedValue(undefined);
  replaceAccounts.mockResolvedValue(undefined);
});

describe('sync', () => {
  it('follows the saved grants while nothing is changed', () => {
    const { draft, hasChanges, sync } = setup();
    sync(organization(['d1'], ['a1']));
    expect(draft.value).toEqual({ districtIds: ['d1'], accountIds: ['a1'] });
    sync(organization(['d2'], []));
    expect(draft.value).toEqual({ districtIds: ['d2'], accountIds: [] });
    expect(hasChanges.value).toBe(false);
  });

  // The page's PATCH re-reads the organisation before the grant calls run.
  it('keeps a changed draft through a re-read', () => {
    const { draft, hasChanges, sync } = setup();
    sync(organization(['d1'], []));
    draft.value = { districtIds: ['d1', 'd2'], accountIds: ['a1'] };
    sync(organization(['d1'], []));
    expect(draft.value).toEqual({
      districtIds: ['d1', 'd2'],
      accountIds: ['a1'],
    });
    expect(hasChanges.value).toBe(true);
  });
});

describe('save', () => {
  it('sends only the lists that changed', async () => {
    const { draft, hasChanges, sync, save } = setup();
    sync(organization(['d1'], ['a1']));
    draft.value = { districtIds: ['d1', 'd2'], accountIds: ['a1'] };
    await expect(save()).resolves.toEqual([]);
    expect(id).toHaveBeenCalledWith('org-1');
    expect(replaceDistricts).toHaveBeenCalledWith(['d1', 'd2'], quiet);
    expect(replaceAccounts).not.toHaveBeenCalled();
    expect(hasChanges.value).toBe(false);
  });

  it('keeps only the failed change for a retry', async () => {
    const { draft, hasChanges, sync, save } = setup();
    sync(organization([], []));
    draft.value = { districtIds: ['d1'], accountIds: ['a1'] };
    replaceAccounts.mockRejectedValueOnce(new Error('422'));
    await expect(save()).resolves.toEqual([
      { part: 'company', error: new Error('422') },
    ]);
    expect(hasChanges.value).toBe(true);

    vi.clearAllMocks();
    await expect(save()).resolves.toEqual([]);
    expect(replaceDistricts).not.toHaveBeenCalled();
    expect(replaceAccounts).toHaveBeenCalledWith(['a1'], quiet);
    expect(hasChanges.value).toBe(false);
  });
});
