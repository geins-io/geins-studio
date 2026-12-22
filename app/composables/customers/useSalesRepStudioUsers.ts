import type { PlainDataItem, SalesRepEntry, User } from '#shared/types';
import { toItems } from '#shared/utils/sales-district';

export interface UseSalesRepStudioUsersOptions {
  salesOrganizationId: MaybeRefOrGetter<string>;
}

export interface UseSalesRepStudioUsersReturnType {
  users: Ref<User[]>;
  load: () => Promise<void>;
  nameOf: (apiUsername: string) => string;
  optionsFor: (
    entry: SalesRepEntry,
    entries: SalesRepEntry[],
  ) => PlainDataItem[];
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
  const takenElsewhere = ref(new Set<string>());

  const fetchOtherReps = async () => {
    const reps = await customerApi.salesRep.queryAll();
    const organizationId = toValue(salesOrganizationId);
    return reps.filter((rep) => rep.salesOrganizationId !== organizationId);
  };

  // Loaded once, when a rep first opens; a failure lets the next open retry.
  let loading: Promise<void> | undefined;
  const load = () => {
    loading ??= (async () => {
      const [userList, otherReps] = await Promise.allSettled([
        userApi.list(),
        fetchOtherReps(),
      ]);
      if (userList.status === 'fulfilled') {
        users.value = toItems<User>(userList.value);
      } else {
        geinsLogError('error loading Studio users:', userList.reason);
        loading = undefined;
      }
      if (otherReps.status === 'fulfilled') {
        takenElsewhere.value = new Set(
          otherReps.value.map((rep) => rep.apiUsername).filter(Boolean),
        );
      } else {
        geinsLogError('error loading sales reps:', otherReps.reason);
        loading = undefined;
      }
    })();
    return loading;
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

  return { users, load, nameOf, optionsFor };
}
