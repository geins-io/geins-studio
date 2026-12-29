import type { SalesDistrictSummary } from '#shared/types';
import type { UseCompanyOptionsReturnType } from './useCompanyOptions';

export interface UseSalesRepGrantOptionsReturnType {
  /** Every company, for the rep's Companies card. */
  companies: UseCompanyOptionsReturnType;
  /** Every district with its company count, for the rep's Districts card. */
  districts: Readonly<Ref<SalesDistrictSummary[]>>;
  districtsLoading: Readonly<Ref<boolean>>;
  /** The last district load failed; the card shows it with a retry. */
  districtsError: Readonly<Ref<boolean>>;
  loadDistricts: () => Promise<void>;
  /** Loads both lists the first time; later calls reuse them. */
  ensureLoaded: () => void;
}

/**
 * The company and district lists the rep page's grant cards pick from, loaded
 * once per organisation page: every opened rep stays mounted, and each would
 * otherwise read every company and district again.
 */
export function useSalesRepGrantOptions(): UseSalesRepGrantOptionsReturnType {
  const companies = useCompanyOptions();
  const { fetchDistricts } = useSalesDistricts();
  const { geinsLogError } = useGeinsLog(
    'composables/customers/useSalesRepGrantOptions',
  );

  const districts = ref<SalesDistrictSummary[]>([]);
  const districtsLoading = ref(false);
  const districtsError = ref(false);
  let requested = false;

  async function loadDistricts() {
    districtsLoading.value = true;
    districtsError.value = false;
    try {
      districts.value = await fetchDistricts();
    } catch (err) {
      geinsLogError('fetching districts failed', err);
      districtsError.value = true;
    } finally {
      districtsLoading.value = false;
    }
  }

  function ensureLoaded() {
    if (requested) return;
    requested = true;
    void companies.load();
    void loadDistricts();
  }

  return {
    companies,
    districts,
    districtsLoading: readonly(districtsLoading),
    districtsError: readonly(districtsError),
    loadDistricts,
    ensureLoaded,
  };
}
