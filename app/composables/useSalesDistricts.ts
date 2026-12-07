import type {
  SalesDistrictHolders,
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
}

/**
 * Reads for the districts page and panel. The `…/query` endpoints are POSTs,
 * so each call opts out of the global error toast — the callers show failures
 * inline (table error state, panel section).
 */
export function useSalesDistricts(): UseSalesDistrictsReturnType {
  const { customerApi } = useGeinsRepository();

  async function fetchDistricts(): Promise<SalesDistrictSummary[]> {
    const districts: SalesDistrictSummary[] = [];
    let page = 1;
    let hasNextPage = true;
    while (hasNextPage) {
      const result = await customerApi.salesDistrict.query(
        { page, pageSize: MAX_PAGE_SIZE },
        { suppressErrorToast: true },
      );
      const items = toItems<SalesDistrictSummary>(result);
      districts.push(...items);
      // An empty page ends it too, so a wrong `hasNextPage` can't loop forever.
      hasNextPage = Boolean(result?.hasNextPage) && items.length > 0;
      page++;
    }
    return districts;
  }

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

  return { fetchDistricts, fetchHolders };
}
