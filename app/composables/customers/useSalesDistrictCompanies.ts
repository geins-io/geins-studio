import type { BulkAction, SalesDistrictPlacedAccount } from '#shared/types';
import { ENTITIES } from '#shared/utils/entities';
import {
  diffDistrictCompanies,
  pickedAfterPartialSave,
  type DistrictCompanyDiff,
} from '#shared/utils/sales-district';

export interface UseSalesDistrictCompaniesReturnType {
  /** The companies placed in the district, as last read. */
  placed: Readonly<Ref<SalesDistrictPlacedAccount[]>>;
  /** The saved company ids; counts a company placed by the last save at once. */
  savedIds: Readonly<Ref<string[]>>;
  /** The company ids on screen; replace it to change them. */
  picked: Ref<string[]>;
  /** What saving adds and removes. */
  changes: ComputedRef<DistrictCompanyDiff>;
  /** The picks differ from the saved ones: feed it to `externalChanges`. */
  hasChanges: ComputedRef<boolean>;
  /** The first read is running. A later one keeps the rows on screen. */
  loading: Readonly<Ref<boolean>>;
  /** The first read failed; show it inline with a retry. */
  error: Readonly<Ref<boolean>>;
  /** Reads the placed companies. Unsaved picks are kept. */
  load: () => Promise<void>;
  /**
   * Saves one call per company, toasts the outcome and reads the companies
   * again. Failed changes stay picked for a retry; read-only ones are dropped.
   */
  save: () => Promise<void>;
}

/**
 * The companies placed in a sales district, picked on its page and saved by
 * the page's Save. No route takes a diff and the replace-all `PUT` fails as a
 * whole, so each company is its own call, which names the ones that failed.
 */
export function useSalesDistrictCompanies(options: {
  districtId: () => string;
}): UseSalesDistrictCompaniesReturnType {
  const { t } = useI18n();
  const { customerApi } = useGeinsRepository();
  const { fetchPlacedCompanies } = useSalesDistricts();
  const { run } = useBulkRunner();
  const { geinsLogError } = useGeinsLog(
    'composables/customers/useSalesDistrictCompanies',
  );
  const entityKey = ENTITIES.district.key;

  const placed = ref<SalesDistrictPlacedAccount[]>([]);
  const savedIds = ref<string[]>([]);
  const picked = ref<string[]>([]);
  const loading = ref(false);
  const error = ref(false);
  let loaded = false;

  const changes = computed(() =>
    diffDistrictCompanies(
      savedIds.value,
      picked.value,
      placed.value.filter((c) => c.readOnly).map((c) => c._id),
    ),
  );
  const hasChanges = computed(
    () => changes.value.add.length > 0 || changes.value.remove.length > 0,
  );

  async function load() {
    if (!loaded) loading.value = true;
    error.value = false;
    try {
      const companies = await fetchPlacedCompanies(options.districtId());
      const unsaved = changes.value;
      placed.value = companies;
      savedIds.value = companies.map((company) => company._id);
      picked.value = pickedAfterPartialSave(savedIds.value, unsaved, [
        ...unsaved.add,
        ...unsaved.remove,
      ]);
      loaded = true;
    } catch (err) {
      geinsLogError('fetching district companies failed', err);
      // The rows of an earlier read are still right: `save` keeps them so.
      error.value = !loaded;
    } finally {
      loading.value = false;
    }
  }

  async function save() {
    const diff = changes.value;
    const adding = new Set(diff.add);
    const account = customerApi.salesDistrict.id(options.districtId()).account;
    const action: BulkAction<undefined> = {
      key: 'district-companies',
      label: t('save'),
      icon: 'Save',
      perItem: {
        concurrency: 5,
        // A read-only placement, here or in the district it would leave.
        isSkipped: (err) => getErrorStatus(err) === 422,
        skippedMessage: (count) =>
          t('customers.bulk_district_skipped', { count }, count),
        failedTitle: () => t('error_updating_entity', { entityKey }),
        failedMessage: (count) =>
          t('districts.save_failed_kept', { count }, count),
      },
      run: (ids, _value, fetchOptions) =>
        Promise.all(
          ids.map((id) =>
            adding.has(id)
              ? account.add(id, fetchOptions)
              : account.remove(id, fetchOptions),
          ),
        ),
      successMessage: () => t('entity_updated', { entityKey }),
    };
    const result = await run(
      action,
      [...diff.add, ...diff.remove],
      undefined,
      'company',
    );

    // Settled here first, so what went through isn't unsaved if the read fails.
    const succeeded = new Set(result.succeeded);
    const removed = new Set(diff.remove.filter((id) => succeeded.has(id)));
    placed.value = placed.value.filter((company) => !removed.has(company._id));
    savedIds.value = [
      ...diff.add.filter((id) => succeeded.has(id)),
      ...savedIds.value.filter((id) => !removed.has(id)),
    ];
    picked.value = pickedAfterPartialSave(savedIds.value, diff, result.failed);
    await load();
  }

  return {
    placed,
    savedIds,
    picked,
    changes,
    hasChanges,
    loading: readonly(loading),
    error: readonly(error),
    load,
    save,
  };
}
