import type {
  EntityBaseWithName,
  SalesCoverage,
  SalesDistrict,
  SalesRep,
} from '#shared/types';
import {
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
  /** Picker options: each rep labelled with its organisation. */
  salesRepOptions: ComputedRef<EntityBaseWithName[]>;
  companySalesReps: ComputedRef<CompanySalesReps>;
  /** Districts, reps and coverage at once; a failed read keeps its last value. */
  load: () => Promise<void>;
  /** Districts only: all a company being created needs. */
  loadDistricts: () => Promise<void>;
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

  const salesRepOptions = computed(() =>
    salesReps.value.map((rep) => ({
      _id: rep._id,
      name: `${rep.displayName} · ${rep.salesOrganizationName}`,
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
    salesRepOptions,
    companySalesReps,
    load,
    loadDistricts,
    saveSalesReps,
  };
}
