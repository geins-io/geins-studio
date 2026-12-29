import type {
  SalesRep,
  SalesRepDraft,
  SalesRepEntry,
  SalesRepSaveFailure,
} from '#shared/types';
import { runPerItem } from '#shared/utils/bulk';

/** The most rep calls Save has in flight at once. */
const SAVE_CONCURRENCY = 4;
// The page names every failed rep in one toast instead of one toast per call.
const OWN_ERROR_TOAST = { suppressErrorToast: true };

export interface UseSalesOrganizationRepsOptions {
  salesOrganizationId: MaybeRefOrGetter<string>;
}

export interface UseSalesOrganizationRepsReturnType {
  // State
  entries: Ref<SalesRepEntry[]>;
  /** The entries the table shows: all but those marked for deletion. */
  visibleEntries: ComputedRef<SalesRepEntry[]>;
  hasChanges: ComputedRef<boolean>;
  /**
   * Reps created here that still need an invite, until `settleInvites`. They
   * stay through a save that partly failed, so a later one can name them.
   */
  awaitingInvite: ComputedRef<SalesRepEntry[]>;
  loading: Ref<boolean>;
  /** Whether the reps have been read at least once. */
  loaded: Ref<boolean>;
  error: Ref<boolean>;

  // Methods
  load: () => Promise<void>;
  addDraft: (
    start?: Partial<SalesRepDraft>,
    from?: Pick<SalesRepEntry, 'personEmail'>,
  ) => string;
  removeDraft: (key: string) => void;
  markForDeletion: (key: string) => void;
  /** The user knows about these invites: all of them, or one rep's. */
  settleInvites: (key?: string) => void;
  /** Resolves to what failed, empty when everything was saved. */
  save: () => Promise<SalesRepSaveFailure[]>;
}

/**
 * The sales organisation's reps on its Sales reps tab — saved ones and unsaved
 * drafts — and the step of the organisation's Save that writes them.
 */
export function useSalesOrganizationReps({
  salesOrganizationId,
}: UseSalesOrganizationRepsOptions): UseSalesOrganizationRepsReturnType {
  const { customerApi } = useGeinsRepository();
  const { geinsLogError } = useGeinsLog(
    'composables/customers/useSalesOrganizationReps',
  );

  const entries = ref<SalesRepEntry[]>([]);
  const visibleEntries = computed(() =>
    entries.value.filter((entry) => !entry.markedForDeletion),
  );
  const hasChanges = computed(() => entries.value.some(isSalesRepEntryDirty));
  const createdKeys = ref(new Set<string>());
  const awaitingInvite = computed(() =>
    salesRepsToInvite(entries.value, createdKeys.value),
  );
  const loading = ref(false);
  const loaded = ref(false);
  const error = ref(false);

  /** Takes in the reps after a load. Unsaved edits, removals and drafts stay. */
  const merge = (reps: SalesRep[]) => {
    const saved = reps.map((rep) => {
      const entry = entries.value.find((e) => e.saved?._id === rep._id);
      if (!entry) {
        return { key: rep._id, saved: rep, draft: salesRepDraftFrom(rep) };
      }
      const dirty = isSalesRepEntryDirty(entry);
      entry.saved = rep;
      if (!dirty) entry.draft = salesRepDraftFrom(rep);
      return entry;
    });
    entries.value = [...saved, ...entries.value.filter((e) => !e.saved)];
  };

  /** Every page: an organisation can have hundreds of reps. A failure shows in the table. */
  const load = async () => {
    loading.value = true;
    error.value = false;
    try {
      merge(
        await customerApi.salesRep.queryAll({
          salesOrganizationIds: [toValue(salesOrganizationId)],
        }),
      );
      loaded.value = true;
    } catch (err) {
      geinsLogError('error loading sales reps:', err);
      error.value = true;
    } finally {
      loading.value = false;
    }
  };

  const addDraft = (
    start?: Partial<SalesRepDraft>,
    from?: Pick<SalesRepEntry, 'personEmail'>,
  ): string => {
    const key = `draft-${generateInternalId()}`;
    entries.value.push({ key, draft: emptySalesRepDraft(start), ...from });
    return key;
  };

  const removeDraft = (key: string) => {
    entries.value = entries.value.filter((e) => e.saved || e.key !== key);
  };

  /** Hides a saved rep until Save deletes it. */
  const markForDeletion = (key: string) => {
    const entry = entries.value.find((e) => e.key === key);
    if (entry?.saved) entry.markedForDeletion = true;
  };

  const settleInvites = (key?: string) => {
    if (key) createdKeys.value.delete(key);
    else createdKeys.value.clear();
  };

  const entryByKey = (key: string) => entries.value.find((e) => e.key === key);

  const deleteEntry = async (key: string) => {
    const entry = entryByKey(key);
    if (!entry?.saved) return;
    await customerApi.salesRep.delete(entry.saved._id, OWN_ERROR_TOAST);
    entries.value = entries.value.filter((e) => e !== entry);
  };

  // A create or PATCH answers the rep without the grants still to send, so the
  // draft keeps its own (and, after a create, any the API gave the new rep).
  // The reload after Save brings the saved grants in.
  const settle = (entry: SalesRepEntry, rep: SalesRep, created = false) => {
    const fresh = salesRepDraftFrom(rep);
    const keep = (draftIds: string[], repIds: string[]) =>
      created ? [...new Set([...draftIds, ...repIds])] : draftIds;
    entry.draft = {
      ...fresh,
      districtIds: keep(entry.draft.districtIds, fresh.districtIds),
      accountIds: keep(entry.draft.accountIds, fresh.accountIds),
    };
    entry.saved = rep;
  };

  /**
   * The replace-all PUTs for the lists that changed; read-only grants stay in
   * them. The rep is stored by now, so a list that fails is reported on its
   * own and doesn't hold back the other.
   */
  const writeGrants = async (
    entry: SalesRepEntry,
  ): Promise<SalesRepSaveFailure[]> => {
    const update = entry.saved && salesRepGrantUpdate(entry.saved, entry.draft);
    if (!entry.saved || !update) return [];
    const { districtIds, accountIds } = update;
    const api = customerApi.salesRep.id(entry.saved._id);
    const failures: SalesRepSaveFailure[] = [];
    if (districtIds) {
      try {
        await api.districts.replace(districtIds, OWN_ERROR_TOAST);
      } catch (error) {
        failures.push({ key: entry.key, part: 'district', error });
      }
    }
    if (accountIds) {
      try {
        await api.accounts.replace(accountIds, OWN_ERROR_TOAST);
      } catch (error) {
        failures.push({ key: entry.key, part: 'company', error });
      }
    }
    return failures;
  };

  const writeRep = async (entry: SalesRepEntry) => {
    if (!entry.saved) {
      const created = await customerApi.salesRep.create(
        salesRepCreateBody(entry.draft, toValue(salesOrganizationId)),
        undefined,
        OWN_ERROR_TOAST,
      );
      // Without the new id a retry would create it twice, so the draft goes
      // and the reload brings the rep in.
      if (!created?._id) {
        entries.value = entries.value.filter((e) => e !== entry);
        return;
      }
      settle(entry, created, true);
    } else {
      const body = salesRepUpdateBody(entry.saved, entry.draft);
      const updated = body
        ? await customerApi.salesRep.update(
            entry.saved._id,
            body,
            undefined,
            OWN_ERROR_TOAST,
          )
        : undefined;
      // With no body back, the reload settles the entry.
      if (updated?._id) settle(entry, updated);
    }
  };

  /**
   * Deletes the removed reps, then updates the changed reps, then creates the
   * drafts, a few at a time. Deletes and updates go first because they can
   * free an email or Studio user a draft takes (its create would answer 409).
   * A rep's grant PUTs follow its own create or PATCH. A failed call keeps its
   * change in the entry, so a retry re-sends only what failed. No call shows
   * the global error toast: the caller tells the user what is returned here.
   */
  const save = async (): Promise<SalesRepSaveFailure[]> => {
    const { deletes, creates, updates } = salesRepSavePlan(entries.value);
    creates.forEach((e) => createdKeys.value.add(e.key));
    const failures: SalesRepSaveFailure[] = [];
    await runPerItem(
      deletes.map((e) => e.key),
      async (key) => {
        try {
          await deleteEntry(key);
        } catch (error) {
          failures.push({ key, part: 'removal', error });
        }
      },
      { concurrency: SAVE_CONCURRENCY },
    );
    const writeEntry = async (key: string) => {
      const entry = entryByKey(key);
      if (!entry) return;
      try {
        await writeRep(entry);
      } catch (error) {
        failures.push({ key, part: 'rep', error });
        return;
      }
      failures.push(...(await writeGrants(entry)));
    };
    for (const batch of [updates, creates]) {
      await runPerItem(
        batch.map((e) => e.key),
        writeEntry,
        { concurrency: SAVE_CONCURRENCY },
      );
    }
    failures.forEach(({ error }) =>
      geinsLogError('error saving sales rep:', error),
    );
    return failures;
  };

  return {
    entries,
    visibleEntries,
    hasChanges,
    awaitingInvite,
    loading,
    loaded,
    error,
    load,
    addDraft,
    removeDraft,
    markForDeletion,
    settleInvites,
    save,
  };
}
