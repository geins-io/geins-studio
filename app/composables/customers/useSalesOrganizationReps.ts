import type { SalesRep, SalesRepDraft, SalesRepEntry } from '#shared/types';
import { runPerItem } from '#shared/utils/bulk';

/** The most rep calls Save has in flight at once. */
const SAVE_CONCURRENCY = 4;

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
  save: () => Promise<boolean>;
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
    await customerApi.salesRep.delete(entry.saved._id);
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

  /** The replace-all PUTs for the lists that changed; read-only grants stay in them. */
  const writeGrants = async (entry: SalesRepEntry) => {
    if (!entry.saved) return;
    const update = salesRepGrantUpdate(entry.saved, entry.draft);
    if (!update) return;
    const api = customerApi.salesRep.id(entry.saved._id);
    if (update.districtIds) await api.districts.replace(update.districtIds);
    if (update.accountIds) await api.accounts.replace(update.accountIds);
  };

  const writeEntry = async (key: string) => {
    const entry = entryByKey(key);
    if (!entry) return;
    if (!entry.saved) {
      const created = await customerApi.salesRep.create(
        salesRepCreateBody(entry.draft, toValue(salesOrganizationId)),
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
        ? await customerApi.salesRep.update(entry.saved._id, body)
        : undefined;
      // With no body back, the reload settles the entry.
      if (updated?._id) settle(entry, updated);
    }
    await writeGrants(entry);
  };

  /**
   * Deletes the removed reps, then updates the changed reps, then creates the
   * drafts, a few at a time. Deletes and updates go first because they can
   * free an email or Studio user a draft takes (its create would answer 409).
   * A rep's grant PUTs follow its own create or PATCH. A failed call keeps its
   * change in the entry (the global API error toast says why), so a retry
   * re-sends only what failed. Returns whether every call succeeded.
   */
  const save = async (): Promise<boolean> => {
    const { deletes, creates, updates } = salesRepSavePlan(entries.value);
    creates.forEach((e) => createdKeys.value.add(e.key));
    const deleted = await runPerItem(
      deletes.map((e) => e.key),
      deleteEntry,
      { concurrency: SAVE_CONCURRENCY },
    );
    const updated = await runPerItem(
      updates.map((e) => e.key),
      writeEntry,
      { concurrency: SAVE_CONCURRENCY },
    );
    const created = await runPerItem(
      creates.map((e) => e.key),
      writeEntry,
      { concurrency: SAVE_CONCURRENCY },
    );
    const errors = [...deleted.errors, ...updated.errors, ...created.errors];
    errors.forEach((err) => geinsLogError('error saving sales rep:', err));
    return errors.length === 0;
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
