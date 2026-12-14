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
});
