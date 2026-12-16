// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { customerRepo } from '../customer';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockFetch: any = vi.fn();

beforeEach(() => {
  mockFetch.mockReset();
});

describe('customerRepo', () => {
  const api = customerRepo(mockFetch);

  describe('salesRep.queryAll', () => {
    const page = (ids: string[], hasNextPage: boolean) => ({
      items: ids.map((_id) => ({ _id })),
      page: 1,
      pageSize: 1000,
      totalCount: ids.length,
      totalPages: 1,
      hasNextPage,
      hasPreviousPage: false,
    });

    it('reads every page with the filter, without the error toast', async () => {
      mockFetch
        .mockResolvedValueOnce(page(['r1', 'r2'], true))
        .mockResolvedValueOnce(page(['r3'], false));
      await expect(
        api.salesRep.queryAll({ salesOrganizationIds: ['org-1'] }),
      ).resolves.toEqual([{ _id: 'r1' }, { _id: 'r2' }, { _id: 'r3' }]);
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch.mock.calls[0]).toEqual([
        '/wholesale/sales-reps/query',
        {
          method: 'POST',
          body: { salesOrganizationIds: ['org-1'], page: 1, pageSize: 1000 },
          suppressErrorToast: true,
        },
      ]);
      expect(mockFetch.mock.calls[1][1].body).toEqual({
        salesOrganizationIds: ['org-1'],
        page: 2,
        pageSize: 1000,
      });
    });
  });

  describe('salesRep.id() grants', () => {
    it('replaces the districts and the companies with one PUT each', async () => {
      mockFetch.mockResolvedValue(null);
      await api.salesRep.id('rep-1').districts.replace(['d1']);
      await api.salesRep.id('rep-1').accounts.replace([]);
      expect(mockFetch.mock.calls[0]).toEqual([
        '/wholesale/sales-reps/rep-1/districts',
        {
          method: 'PUT',
          body: { districtIds: ['d1'] },
          errorContext: { action: 'updating', entity: 'sales_rep' },
        },
      ]);
      expect(mockFetch.mock.calls[1]).toEqual([
        '/wholesale/sales-reps/rep-1/accounts',
        {
          method: 'PUT',
          body: { accountIds: [] },
          errorContext: { action: 'updating', entity: 'sales_rep' },
        },
      ]);
    });

    it("reads one page of the rep's companies, without the error toast", async () => {
      mockFetch.mockResolvedValue({ items: [], totalCount: 0 });
      await api.salesRep
        .id('rep-1')
        .accounts.query({ search: 'acme', page: 2, pageSize: 10 });
      expect(mockFetch.mock.calls[0]).toEqual([
        '/wholesale/sales-reps/rep-1/accounts/query',
        {
          method: 'POST',
          body: { search: 'acme', page: 2, pageSize: 10 },
          suppressErrorToast: true,
        },
      ]);
    });
  });

  describe('company.queryAll', () => {
    it('reads every page with the filter, without the error toast', async () => {
      const page = (ids: string[], hasNextPage: boolean) => ({
        items: ids.map((_id) => ({ _id })),
        hasNextPage,
      });
      mockFetch
        .mockResolvedValueOnce(page(['c1', 'c2'], true))
        .mockResolvedValueOnce(page(['c3'], false));
      await expect(
        api.company.queryAll({ inNoSalesDistrict: true }),
      ).resolves.toEqual([{ _id: 'c1' }, { _id: 'c2' }, { _id: 'c3' }]);
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch.mock.calls[0]).toEqual([
        '/wholesale/account/query',
        {
          method: 'POST',
          body: { inNoSalesDistrict: true, page: 1, pageSize: 1000 },
          suppressErrorToast: true,
        },
      ]);
      expect(mockFetch.mock.calls[1][1].body).toEqual({
        inNoSalesDistrict: true,
        page: 2,
        pageSize: 1000,
      });
    });
  });

  describe('salesRep.id().accounts.queryAll', () => {
    it("reads every page of the rep's companies, without the error toast", async () => {
      const page = (ids: string[], hasNextPage: boolean) => ({
        items: ids.map((_id) => ({ _id })),
        hasNextPage,
      });
      mockFetch
        .mockResolvedValueOnce(page(['c1'], true))
        .mockResolvedValueOnce(page(['c2'], false));
      await expect(
        api.salesRep.id('rep-1').accounts.queryAll(),
      ).resolves.toEqual([{ _id: 'c1' }, { _id: 'c2' }]);
      expect(mockFetch.mock.calls[0]).toEqual([
        '/wholesale/sales-reps/rep-1/accounts/query',
        {
          method: 'POST',
          body: { page: 1, pageSize: 1000 },
          suppressErrorToast: true,
        },
      ]);
      expect(mockFetch.mock.calls[1][1].body).toEqual({
        page: 2,
        pageSize: 1000,
      });
    });
  });
});
