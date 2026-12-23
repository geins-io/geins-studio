// @vitest-environment node
/* eslint-disable import/order, import/first */
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SalesDistrictPlacedAccount } from '#shared/types';

const { add, remove, id, fetchPlacedCompanies, toast } = vi.hoisted(() => {
  const add = vi.fn();
  const remove = vi.fn();
  return {
    add,
    remove,
    id: vi.fn(() => ({ account: { add, remove } })),
    fetchPlacedCompanies: vi.fn(),
    toast: vi.fn(),
  };
});

mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }));
mockNuxtImport('useGeinsLog', () => () => ({ geinsLogError: vi.fn() }));
mockNuxtImport('useGeinsRepository', () => () => ({
  customerApi: { salesDistrict: { id } },
}));
mockNuxtImport('useSalesDistricts', () => () => ({ fetchPlacedCompanies }));
vi.mock('@/components/ui/toast/use-toast', () => ({
  useToast: () => ({ toast }),
}));

import { useSalesDistrictCompanies } from '../customers/useSalesDistrictCompanies';

const company = (
  _id: string,
  readOnly = false,
): SalesDistrictPlacedAccount => ({
  _id,
  _type: 'geins.wholesale_sales_district_account',
  name: `Company ${_id}`,
  externalId: '',
  active: true,
  source: readOnly ? 'monitor' : 'sonora',
  readOnly,
});
const apiError = (statusCode: number) =>
  Object.assign(new Error('failed'), { statusCode });

/** The companies the API has in the district; `add` and `remove` change it. */
let server: SalesDistrictPlacedAccount[] = [];

const setup = async (...companies: SalesDistrictPlacedAccount[]) => {
  server = companies;
  const result = useSalesDistrictCompanies({ districtId: () => 'd1' });
  await result.load();
  return result;
};

beforeEach(() => {
  vi.clearAllMocks();
  fetchPlacedCompanies.mockImplementation(async () => [...server]);
  add.mockImplementation(async (companyId: string) => {
    server = [...server, company(companyId)];
  });
  remove.mockImplementation(async (companyId: string) => {
    server = server.filter((placed) => placed._id !== companyId);
  });
});

describe('load', () => {
  it('picks the placed companies, with nothing to save', async () => {
    const { picked, placed, savedIds, hasChanges, loading } = await setup(
      company('a'),
      company('b'),
    );
    expect(fetchPlacedCompanies).toHaveBeenCalledWith('d1');
    expect(placed.value).toHaveLength(2);
    expect(savedIds.value).toEqual(['a', 'b']);
    expect(picked.value).toEqual(['a', 'b']);
    expect(hasChanges.value).toBe(false);
    expect(loading.value).toBe(false);
  });

  it('flags a failed first read, and a retry clears it', async () => {
    fetchPlacedCompanies.mockRejectedValueOnce(apiError(500));
    const { error, load, picked } = await setup(company('a'));
    expect(error.value).toBe(true);
    await load();
    expect(error.value).toBe(false);
    expect(picked.value).toEqual(['a']);
  });

  it('keeps unsaved picks through a later read', async () => {
    const { picked, changes, load } = await setup(company('a'), company('b'));
    picked.value = ['new', 'a'];
    server = [...server, company('c')];
    await load();
    expect(changes.value).toEqual({ add: ['new'], remove: ['b'] });
    expect(picked.value).toContain('c');
  });
});

describe('changes', () => {
  it('never removes a read-only placement', async () => {
    const { picked, changes } = await setup(company('a'), company('b', true));
    picked.value = [];
    expect(changes.value).toEqual({ add: [], remove: ['a'] });
  });
});

describe('save', () => {
  it('makes one call per company and settles on the result', async () => {
    const { picked, savedIds, hasChanges, save } = await setup(
      company('a'),
      company('b'),
    );
    picked.value = ['c', 'd', 'a'];
    await save();
    expect(id).toHaveBeenCalledWith('d1');
    expect(add.mock.calls.map(([companyId]) => companyId)).toEqual(['c', 'd']);
    expect(remove.mock.calls.map(([companyId]) => companyId)).toEqual(['b']);
    expect([...savedIds.value].sort()).toEqual(['a', 'c', 'd']);
    expect(hasChanges.value).toBe(false);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({
      title: 'entity_updated',
      variant: 'positive',
    });
  });

  it('keeps the companies that failed picked for a retry', async () => {
    const { picked, changes, save } = await setup(company('a'), company('b'));
    picked.value = ['c', 'd'];
    const saveOne = add.getMockImplementation()!;
    add.mockImplementation(async (companyId: string) => {
      if (companyId === 'c') throw apiError(500);
      await saveOne(companyId);
    });
    remove.mockImplementationOnce(async () => {
      throw apiError(500);
    });
    await save();
    expect(changes.value).toEqual({ add: ['c'], remove: ['a'] });
  });

  // A 422 is a read-only placement: retrying it can't work.
  it('drops the companies the API skipped', async () => {
    const { picked, hasChanges, save } = await setup(company('a'));
    picked.value = ['locked', 'a'];
    add.mockRejectedValueOnce(apiError(422));
    await save();
    expect(picked.value).toEqual(['a']);
    expect(hasChanges.value).toBe(false);
  });

  it("isn't unsaved when only the read after it fails", async () => {
    const { picked, placed, savedIds, hasChanges, error, save } = await setup(
      company('a'),
      company('b'),
    );
    picked.value = ['c', 'a'];
    fetchPlacedCompanies.mockRejectedValueOnce(apiError(500));
    await save();
    expect(savedIds.value).toEqual(['c', 'a']);
    expect(picked.value).toEqual(['c', 'a']);
    expect(placed.value.map((placedCompany) => placedCompany._id)).toEqual([
      'a',
    ]);
    expect(hasChanges.value).toBe(false);
    expect(error.value).toBe(false);
  });
});
