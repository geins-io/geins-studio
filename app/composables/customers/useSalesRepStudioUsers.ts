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
  /** Only the users, for names and emails: skips the read of every rep. */
  loadUsers: () => Promise<void>;
  /** The users and who is a rep already, for picking one. */
  load: () => Promise<void>;
  /** Only who is a rep already, for `takenEmails`. `again` reads it anew. */
  loadTaken: (options?: { again?: boolean }) => Promise<void>;
  nameOf: (apiUsername: string) => string;
  optionsFor: (
    entry: SalesRepEntry,
    entries: SalesRepEntry[],
  ) => PlainDataItem[];
  picksFor: (entries: SalesRepEntry[]) => SalesRepPick[];
  /**
   * The storefront logins that belong to a rep, lowercase: other organisations'
   * and these entries', but not the entry with `ownKey`.
   */
  takenEmails: (entries: SalesRepEntry[], ownKey?: string) => Set<string>;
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
  const takenEmailsElsewhere = ref(new Set<string>());
  // The other organisations' reps are read, or that failed.
  const takenSettled = ref(false);

  // Each list is read once, whoever asks first; a failed read is logged and
  // tried again on the next call. Resolves to whether it worked.
  const readOnce = (what: string, read: () => Promise<void>) => {
    let request: Promise<boolean> | undefined;
    return (again = false) => {
      if (again) request = undefined;
      request ??= read().then(
        () => true,
        (err) => {
          geinsLogError(`error loading ${what}:`, err);
          request = undefined;
          return false;
        },
      );
      return request;
    };
  };

  const readUsers = readOnce('Studio users', async () => {
    users.value = toItems<User>(await userApi.list());
  });
  const readOtherReps = readOnce('sales reps', async () => {
    const reps = await customerApi.salesRep.queryAll();
    const organizationId = toValue(salesOrganizationId);
    const others = reps.filter(
      (rep) => rep.salesOrganizationId !== organizationId,
    );
    takenElsewhere.value = new Set(
      others.map((rep) => rep.apiUsername).filter(Boolean),
    );
    takenEmailsElsewhere.value = new Set(
      others
        .map((rep) => rep.user?._id.trim().toLowerCase() ?? '')
        .filter(Boolean),
    );
  });

  const loadUsers = async () => {
    await readUsers();
  };
  const loadTaken = async ({ again = false } = {}) => {
    await readOtherReps(again);
  };

  let loaded = false;
  const load = async () => {
    if (loaded) return;
    loading.value = true;
    error.value = false;
    const results = await Promise.all([readUsers(), readOtherReps()]);
    takenSettled.value = true;
    loaded = results.every(Boolean);
    error.value = !loaded;
    loading.value = false;
  };

  const nameOf = (apiUsername: string) => {
    if (!apiUsername) return '';
    const user = users.value.find((u) => u._id === apiUsername);
    return user ? fullName(user) : apiUsername;
  };

  // The users can be in before the other reps. Until those settle, only the
  // rep's own user is offered: anyone else might be a rep already.
  const optionsFor = (entry: SalesRepEntry, entries: SalesRepEntry[]) =>
    salesRepStudioOptions(
      takenSettled.value
        ? users.value
        : users.value.filter((user) => user._id === entry.draft.apiUsername),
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

  const takenEmails = (entries: SalesRepEntry[], ownKey?: string) =>
    new Set([
      ...takenEmailsElsewhere.value,
      ...salesRepTakenEmails(entries.filter((entry) => entry.key !== ownKey)),
    ]);

  return {
    users,
    loading,
    error,
    loadUsers,
    load,
    loadTaken,
    nameOf,
    optionsFor,
    picksFor,
    takenEmails,
  };
}
