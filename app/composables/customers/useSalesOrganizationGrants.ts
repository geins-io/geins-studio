import type {
  SalesOrganization,
  SalesOrganizationGrantIds,
  SalesOrganizationGrantSaveFailure,
} from '#shared/types';

export interface UseSalesOrganizationGrantsReturnType {
  /** The grants on screen; replace it to change them. */
  draft: Ref<SalesOrganizationGrantIds>;
  /** The draft differs from the saved grants: feed it to `externalChanges`. */
  hasChanges: ComputedRef<boolean>;
  /** What the draft adds, for the internal-team confirm. */
  added: ComputedRef<SalesOrganizationGrantIds>;
  /**
   * Takes the saved grants from an organisation response. A draft without
   * changes follows them; a changed one is kept, so a re-read between the
   * organisation's update and the grant calls doesn't lose it.
   */
  sync: (
    organization: Pick<SalesOrganization, 'districts' | 'accounts'>,
  ) => void;
  /**
   * Sends one replace-all `PUT` per changed list. A failed call keeps its
   * change and shows no global error toast: the caller tells the user. Resolves
   * to what failed, empty when all went through.
   */
  save: () => Promise<SalesOrganizationGrantSaveFailure[]>;
}

const emptyGrants = (): SalesOrganizationGrantIds => ({
  districtIds: [],
  accountIds: [],
});

/**
 * The sales organisation's own grants (districts and single companies),
 * picked on its Companies tab and saved by the page's Save.
 */
export function useSalesOrganizationGrants(options: {
  salesOrganizationId: () => string;
}): UseSalesOrganizationGrantsReturnType {
  const { customerApi } = useGeinsRepository();
  const { geinsLogError } = useGeinsLog(
    'composables/useSalesOrganizationGrants',
  );

  const saved = ref<SalesOrganizationGrantIds>(emptyGrants());
  const draft = ref<SalesOrganizationGrantIds>(emptyGrants());

  const savePlan = computed(() =>
    salesOrganizationGrantSavePlan(saved.value, draft.value),
  );
  const hasChanges = computed(() => Object.keys(savePlan.value).length > 0);
  const added = computed(() =>
    addedSalesOrganizationGrants(saved.value, draft.value),
  );

  function sync(
    organization: Pick<SalesOrganization, 'districts' | 'accounts'>,
  ) {
    const next = {
      districtIds: salesGrantIds(organization.districts),
      accountIds: salesGrantIds(organization.accounts),
    };
    if (!hasChanges.value) {
      draft.value = {
        districtIds: [...next.districtIds],
        accountIds: [...next.accountIds],
      };
    }
    saved.value = next;
  }

  async function save(): Promise<SalesOrganizationGrantSaveFailure[]> {
    const grants = customerApi.salesOrganization.id(
      options.salesOrganizationId(),
    ).grants;
    const { districtIds, accountIds } = savePlan.value;
    const failures: SalesOrganizationGrantSaveFailure[] = [];
    if (districtIds) {
      try {
        await grants.replaceDistricts(districtIds, {
          suppressErrorToast: true,
        });
        saved.value = { ...saved.value, districtIds };
      } catch (err) {
        geinsLogError('saving district grants failed', err);
        failures.push({ part: 'district', error: err });
      }
    }
    if (accountIds) {
      try {
        await grants.replaceAccounts(accountIds, { suppressErrorToast: true });
        saved.value = { ...saved.value, accountIds };
      } catch (err) {
        geinsLogError('saving company grants failed', err);
        failures.push({ part: 'company', error: err });
      }
    }
    return failures;
  }

  return {
    draft,
    hasChanges,
    added,
    sync,
    save,
  };
}
