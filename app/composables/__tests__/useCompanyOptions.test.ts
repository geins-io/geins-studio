// @vitest-environment node
/* eslint-disable import/order, import/first */
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { beforeEach, describe, it, expect, vi } from 'vitest';

const { query, list } = vi.hoisted(() => ({
  query: vi.fn(),
  list: vi.fn(),
}));

mockNuxtImport('useGeinsRepository', () => () => ({
  customerApi: {
    company: { query },
    salesOrganization: { list },
  },
}));
mockNuxtImport('useGeinsLog', () => () => ({ geinsLogError: vi.fn() }));

import { useCompanyOptions } from '../customers/useCompanyOptions';

const row = (_id: string, salesOrganizationId?: string) => ({
  _id,
  name: `Company ${_id}`,
  externalId: '',
  active: true,
  salesDistrictId: '',
  salesDistrictName: '',
  salesOrganizationId,
});
const page = (items: unknown[], hasNextPage = false) => ({
  items,
  hasNextPage,
});

beforeEach(() => {
  vi.clearAllMocks();
  list.mockResolvedValue([{ _id: 'org-1', name: 'Acme Partners' }]);
});

describe('useCompanyOptions', () => {
  it('reads every page with the filter and names the organisations', async () => {
    query
      .mockResolvedValueOnce(page([row('c1')], true))
      .mockResolvedValueOnce(page([row('c2', 'org-1')]));
    const { options, loading, error, load } = useCompanyOptions();

    await load({ inNoSalesDistrict: true });

    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1]?.[0]).toMatchObject({
      inNoSalesDistrict: true,
      page: 2,
    });
    expect(query.mock.calls[0]?.[1]).toEqual({ suppressErrorToast: true });
    expect(options.value.map((o) => o._id)).toEqual(['c1', 'c2']);
    expect(options.value[1]?.salesOrganizationName).toBe('Acme Partners');
    expect(loading.value).toBe(false);
    expect(error.value).toBe(false);
  });

  it('still loads the companies when the organisations fail', async () => {
    query.mockResolvedValueOnce(page([row('c1', 'org-1')]));
    list.mockRejectedValueOnce(new Error('down'));
    const { options, error, load } = useCompanyOptions();

    await load();

    expect(error.value).toBe(false);
    expect(options.value[0]?.salesOrganizationId).toBe('org-1');
    expect(options.value[0]?.salesOrganizationName).toBeUndefined();
  });

  it('flags a failed company load', async () => {
    query.mockRejectedValueOnce(new Error('down'));
    const { options, loading, error, load } = useCompanyOptions();

    await load();

    expect(error.value).toBe(true);
    expect(loading.value).toBe(false);
    expect(options.value).toEqual([]);
  });

  it('drops the answer of a load that a newer one overtook', async () => {
    let resolve!: (value: unknown) => void;
    query.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    query.mockResolvedValueOnce(page([row('c2')]));
    const { options, loading, load } = useCompanyOptions();

    const overtaken = load();
    await load();
    resolve(page([row('c1')]));
    await overtaken;

    expect(options.value.map((company) => company._id)).toEqual(['c2']);
    expect(loading.value).toBe(false);
  });
});
