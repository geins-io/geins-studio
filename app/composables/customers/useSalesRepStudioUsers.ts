import type {
  PlainDataItem,
  SalesRepEntry,
  SalesRepPick,
  User,
} from '#shared/types';
import { toItems } from '#shared/utils/sales-district';

export interface UseSalesRepStudioUsersOptions {
  salesOrganizationId: MaybeRefOrGetter<string>;
}

export interface UseSalesRepStudioUsersReturnType {
  users: Ref<User[]>;
  loading: Ref<boolean>;
  /** The last load failed, so the list or who's taken isn't known. */
  error: Ref<boolean>;
  load: () => Promise<void>;
  nameOf: (apiUsername: string) => string;
  optionsFor: (
    entry: SalesRepEntry,
    entries: SalesRepEntry[],
  ) => PlainDataItem[];
  picksFor: (entries: SalesRepEntry[]) => SalesRepPick[];
}

/**
 * The Studio users a sales rep's Studio login is picked from: the merchant's
 * users (`userApi.list()`), with the ones another rep has disabled — in another
 * organisation (one read of every rep) or in this one's entries, drafts
 * included.
 */
export function useSalesRepStudioUsers({
  salesOrganizationId,
}: UseSalesRepStudioUsersOptions): UseSalesRepStudioUsersReturnType {
  const { t } = useI18n();
  const { userApi, customerApi } = useGeinsRepository();
  const { geinsLogError } = useGeinsLog(
    'composables/customers/useSalesRepStudioUsers',
  );

  const users = ref<User[]>([]);
  const loading = ref(false);
  const error = ref(false);
  const takenElsewhere = ref(new Set<string>());

  const fetchOtherReps = async () => {
    const reps = await customerApi.salesRep.queryAll();
    const organizationId = toValue(salesOrganizationId);
    return reps.filter((rep) => rep.salesOrganizationId !== organizationId);
  };

  // Loaded once, when a rep first opens or Add sales rep offers the users; a
  // failure lets the next call retry.
  let request: Promise<void> | undefined;
  const load = () => {
    request ??= (async () => {
      loading.value = true;
      error.value = false;
      const [userList, otherReps] = await Promise.allSettled([
        userApi.list(),
        fetchOtherReps(),
      ]);
      if (userList.status === 'fulfilled') {
        users.value = toItems<User>(userList.value);
      } else {
        geinsLogError('error loading Studio users:', userList.reason);
        error.value = true;
      }
      if (otherReps.status === 'fulfilled') {
        takenElsewhere.value = new Set(
          otherReps.value.map((rep) => rep.apiUsername).filter(Boolean),
        );
      } else {
        geinsLogError('error loading sales reps:', otherReps.reason);
        error.value = true;
      }
      if (error.value) request = undefined;
      loading.value = false;
    })();
    return request;
  };

  const nameOf = (apiUsername: string) => {
    if (!apiUsername) return '';
    const user = users.value.find((u) => u._id === apiUsername);
    return user ? fullName(user) : apiUsername;
  };

  const optionsFor = (entry: SalesRepEntry, entries: SalesRepEntry[]) =>
    salesRepStudioOptions(
      users.value,
      takenElsewhere.value,
      entry,
      entries,
      t('sales_organisations.add_rep_taken'),
    );

  const picksFor = (entries: SalesRepEntry[]) =>
    salesRepStudioPicks(
      users.value,
      salesRepTakenStudioUsers(takenElsewhere.value, entries),
    );

  return { users, loading, error, load, nameOf, optionsFor, picksFor };
}
