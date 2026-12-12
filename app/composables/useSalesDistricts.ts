import type {
  CustomerCompanySummary,
  PagedResult,
  SalesDistrictHolders,
  SalesDistrictPlacedAccount,
  SalesDistrictSummary,
  SalesRep,
} from '#shared/types';
import {
  organizationsHoldingDistrict,
  toItems,
} from '#shared/utils/sales-district';

/** The API's largest page for the wholesale `…/query` endpoints. */
const MAX_PAGE_SIZE = 1000;

export interface UseSalesDistrictsReturnType {
  /** Every district as a list row (with `accountCount`), across all pages. */
  fetchDistricts: () => Promise<SalesDistrictSummary[]>;
  /** The organisations and reps holding a district. */
  fetchHolders: (districtId: string) => Promise<SalesDistrictHolders>;
  /** The companies placed in a district, across all pages (with `readOnly`). */
  fetchPlacedCompanies: (
    districtId: string,
  ) => Promise<SalesDistrictPlacedAccount[]>;
  /** Every company with its current district, across all pages. */
  fetchCompanies: () => Promise<CustomerCompanySummary[]>;
}

/**
 * Reads for the districts page and panel. The `…/query` endpoints are POSTs,
 * so each call opts out of the global error toast — the callers show failures
 * inline (table error state, panel section).
 */
export function useSalesDistricts(): UseSalesDistrictsReturnType {
  const { customerApi } = useGeinsRepository();

  async function fetchAllPages<T>(
    fetchPage: (page: number) => Promise<PagedResult<T> | undefined>,
  ): Promise<T[]> {
    const all: T[] = [];
    let page = 1;
    let hasNextPage = true;
    while (hasNextPage) {
      const result = await fetchPage(page);
      const items = toItems<T>(result);
      all.push(...items);
      // An empty page ends it too, so a wrong `hasNextPage` can't loop forever.
      hasNextPage = Boolean(result?.hasNextPage) && items.length > 0;
      page++;
    }
    return all;
  }

  const fetchDistricts = () =>
    fetchAllPages<SalesDistrictSummary>((page) =>
      customerApi.salesDistrict.query(
        { page, pageSize: MAX_PAGE_SIZE },
        { suppressErrorToast: true },
      ),
    );

  const fetchPlacedCompanies = (districtId: string) =>
    fetchAllPages<SalesDistrictPlacedAccount>((page) =>
      customerApi.salesDistrict
        .id(districtId)
        .accounts.query(
          { page, pageSize: MAX_PAGE_SIZE },
          { suppressErrorToast: true },
        ),
    );

  const fetchCompanies = () =>
    fetchAllPages<CustomerCompanySummary>((page) =>
      customerApi.company.query(
        { page, pageSize: MAX_PAGE_SIZE },
        { suppressErrorToast: true },
      ),
    );

  async function fetchHolders(
    districtId: string,
  ): Promise<SalesDistrictHolders> {
    // Organisations have no district filter; a merchant has only a few.
    const [organizations, reps] = await Promise.all([
      // A GET: never raises the global error toast.
      customerApi.salesOrganization.list(),
      customerApi.salesRep.query(
        { salesDistrictIds: [districtId], pageSize: MAX_PAGE_SIZE },
        { suppressErrorToast: true },
      ),
    ]);
    return {
      organizations: organizationsHoldingDistrict(
        toItems(organizations),
        districtId,
      ),
      reps: toItems<SalesRep>(reps),
    };
  }

  return { fetchDistricts, fetchHolders, fetchPlacedCompanies, fetchCompanies };
}
