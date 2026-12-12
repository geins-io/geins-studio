import type {
  EntityBaseWithName,
  SalesCoverage,
  SalesDistrict,
  SalesOrganization,
  SalesRep,
} from '#shared/types';
import {
  salesRepLabel,
  splitCompanySalesReps,
  type CompanySalesReps,
} from '#shared/utils/company-sales';
import { toItems } from '#shared/utils/sales-district';

/** The API's largest page for the wholesale `…/query` endpoints. */
const MAX_PAGE_SIZE = 1000;

export interface UseCompanySalesReturnType {
  districts: Ref<SalesDistrict[]>;
  /** Every active rep, internal and partner. */
  salesReps: Ref<SalesRep[]>;
  coverage: Ref<SalesCoverage | null>;
  /** The sales organisation the company is, if any. */
  salesOrganization: Ref<SalesOrganization | null>;
  /** Its reps, active and inactive; `null` when the count failed. */
  salesOrganizationRepCount: Ref<number | null>;
  /** Picker options: each rep labelled with its organisation. */
  salesRepOptions: ComputedRef<EntityBaseWithName[]>;
  companySalesReps: ComputedRef<CompanySalesReps>;
  /** Districts, reps and coverage at once; a failed read keeps its last value. */
  load: () => Promise<void>;
  /** Districts only: all a company being created needs. */
  loadDistricts: () => Promise<void>;
  /** The organisation and its rep count; no id clears them. */
  loadSalesOrganization: (id?: string) => Promise<void>;
  /** Grants and takes away direct reps; `false` when any call failed. */
  saveSalesReps: (from: string[], to: string[]) => Promise<boolean>;
}

/**
 * Who sells to a company: its district, the reps granted it directly, and the
 * ones that reach it through the district. The account's own `salesReps` field
 * is deprecated, so the company page reads and writes reps through this.
 */
export function useCompanySales(
  companyId: MaybeRefOrGetter<string>,
): UseCompanySalesReturnType {
  const { customerApi } = useGeinsRepository();
  const { geinsLogError } = useGeinsLog('composables/useCompanySales.ts');

  const districts = ref<SalesDistrict[]>([]);
  const salesReps = ref<SalesRep[]>([]);
  const coverage = ref<SalesCoverage | null>(null);
  const salesOrganization = ref<SalesOrganization | null>(null);
  const salesOrganizationRepCount = ref<number | null>(null);

  const salesRepOptions = computed(() =>
    salesReps.value.map((rep) => ({
      _id: rep._id,
      name: salesRepLabel(rep),
    })),
  );

  const companySalesReps = computed(() =>
    splitCompanySalesReps(
      toValue(companyId),
      salesReps.value,
      coverage.value?.salesReps ?? [],
    ),
  );

  async function fetchActiveSalesReps(): Promise<SalesRep[]> {
    const reps: SalesRep[] = [];
    let page = 1;
    let hasNextPage = true;
    while (hasNextPage) {
      const result = await customerApi.salesRep.query(
        { active: true, page, pageSize: MAX_PAGE_SIZE },
        { suppressErrorToast: true },
      );
      const items = toItems<SalesRep>(result);
      reps.push(...items);
      // An empty page ends it too, so a wrong `hasNextPage` can't loop forever.
      hasNextPage = Boolean(result?.hasNextPage) && items.length > 0;
      page++;
    }
    return reps;
  }

  async function loadDistricts(): Promise<void> {
    try {
      districts.value = toItems<SalesDistrict>(
        await customerApi.salesDistrict.list(),
      );
    } catch (error) {
      geinsLogError('districts', error);
    }
  }

  async function loadSalesOrganization(id?: string): Promise<void> {
    if (!id) {
      salesOrganization.value = null;
      salesOrganizationRepCount.value = null;
      return;
    }
    const api = customerApi.salesOrganization;
    const [organizationResult, countResult] = await Promise.allSettled([
      api.get(id),
      api.id(id).salesRepCount(),
    ]);
    if (organizationResult.status === 'fulfilled') {
      salesOrganization.value = organizationResult.value;
    } else {
      geinsLogError('sales organisation', organizationResult.reason);
    }
    salesOrganizationRepCount.value =
      countResult.status === 'fulfilled' ? countResult.value : null;
  }

  async function load(): Promise<void> {
    const id = toValue(companyId);
    const [, repsResult, coverageResult] = await Promise.allSettled([
      loadDistricts(),
      fetchActiveSalesReps(),
      customerApi.company.salesCoverage(id),
    ]);
    if (repsResult.status === 'fulfilled') {
      salesReps.value = repsResult.value;
    } else {
      geinsLogError('sales reps', repsResult.reason);
    }
    if (coverageResult.status === 'fulfilled') {
      coverage.value = coverageResult.value;
    } else {
      geinsLogError('sales coverage', coverageResult.reason);
    }
  }

  async function saveSalesReps(from: string[], to: string[]): Promise<boolean> {
    const id = toValue(companyId);
    const added = to.filter((repId) => !from.includes(repId));
    const removed = from.filter((repId) => !to.includes(repId));
    // Both calls are idempotent, so a retry after a partial failure is safe.
    const results = await Promise.allSettled([
      ...added.map((repId) => customerApi.salesRep.id(repId).account.add(id)),
      ...removed.map((repId) =>
        customerApi.salesRep.id(repId).account.remove(id),
      ),
    ]);
    return results.every((result) => result.status === 'fulfilled');
  }

  return {
    districts,
    salesReps,
    coverage,
    salesOrganization,
    salesOrganizationRepCount,
    salesRepOptions,
    companySalesReps,
    load,
    loadDistricts,
    loadSalesOrganization,
    saveSalesReps,
  };
}
