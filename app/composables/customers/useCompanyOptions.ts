import type {
  CustomerCompanyOption,
  CustomerCompanyOptionsFilter,
  CustomerCompanySummary,
  SalesOrganization,
} from '#shared/types';
import { companyOptionsFrom } from '#shared/utils/company-options';
import {
  fetchAllPages,
  MAX_PAGE_SIZE,
  toItems,
} from '#shared/utils/sales-district';

export interface UseCompanyOptionsReturnType {
  /** The loaded companies, each sales organisation named. */
  options: Readonly<Ref<CustomerCompanyOption[]>>;
  loading: Readonly<Ref<boolean>>;
  /** The last load failed; show it inline with a retry. */
  error: Readonly<Ref<boolean>>;
  /** Every page matching `filter` (or every company); replaces `options`. */
  load: (filter?: CustomerCompanyOptionsFilter) => Promise<void>;
  /** Empties `options` and drops the answer of a load still running. */
  clear: () => void;
}

/**
 * The companies for a picker that places or grants them (district quick add,
 * organisation and rep grants). Reads every page of `POST /wholesale/account/query`
 * without the global error toast — the picker shows failures inline — and
 * names each sales organisation from the organisations list (a few rows).
 */
export function useCompanyOptions(): UseCompanyOptionsReturnType {
  const { customerApi } = useGeinsRepository();
  const { geinsLogError } = useGeinsLog('composables/useCompanyOptions');

  const options = ref<CustomerCompanyOption[]>([]);
  const loading = ref(false);
  const error = ref(false);
  let requestId = 0;

  // Only names the marking: without it a company still shows as one.
  async function fetchOrganizations(): Promise<SalesOrganization[]> {
    try {
      return toItems<SalesOrganization>(
        await customerApi.salesOrganization.list(),
      );
    } catch (err) {
      geinsLogError('fetching sales organisations failed', err);
      return [];
    }
  }

  async function load(filter: CustomerCompanyOptionsFilter = {}) {
    const id = ++requestId;
    loading.value = true;
    error.value = false;
    try {
      const [companies, organizations] = await Promise.all([
        fetchAllPages<CustomerCompanySummary>((page) =>
          customerApi.company.query(
            { ...filter, page, pageSize: MAX_PAGE_SIZE },
            { suppressErrorToast: true },
          ),
        ),
        fetchOrganizations(),
      ]);
      if (id === requestId) {
        options.value = companyOptionsFrom(companies, organizations);
      }
    } catch (err) {
      if (id !== requestId) return;
      geinsLogError('fetching companies failed', err);
      error.value = true;
    } finally {
      if (id === requestId) loading.value = false;
    }
  }

  function clear() {
    requestId++;
    options.value = [];
    loading.value = false;
    error.value = false;
  }

  return {
    // Not `readonly()`: it deep-freezes the array, which a picker's array prop rejects.
    options,
    loading: readonly(loading),
    error: readonly(error),
    load,
    clear,
  };
}
