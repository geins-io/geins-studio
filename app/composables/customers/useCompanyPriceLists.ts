import type {
  CompanyPriceListEntry,
  CustomerCompanyBase,
  CustomerPriceList,
  PriceListContent,
  ProductPriceList,
  ProductPriceListApiOptions,
  ProductPriceListCreate,
} from '#shared/types';
import {
  companyPriceListContentFromSource,
  companyPriceListCreateBody,
  companyPriceListUpdateBody,
  getCompanyPriceListSaveAction,
  isCompanyPriceListEntryDirty,
  type CompanyPriceListSaveAction,
} from '#shared/utils/price-list';

export type CompanyPriceListSlot = Pick<
  CompanyPriceListEntry,
  'channel' | 'currency'
>;

/** What a draft starts with: its switch, and the content of a list it starts from. */
export type CompanyPriceListDraftStart = Partial<
  Pick<CompanyPriceListEntry, 'active' | 'content' | 'exVat'>
>;

export interface UseCompanyPriceListsOptions {
  companyId: MaybeRefOrGetter<string>;
  /** The saved company: its name, external id and channels name new lists. */
  company: MaybeRefOrGetter<
    Partial<Pick<CustomerCompanyBase, 'name' | 'externalId' | 'channels'>>
  >;
  /** Runs after each list saves, before the next one, e.g. to re-seed its editor. */
  onSaved?: (
    entry: CompanyPriceListEntry,
    saved: ProductPriceList,
    action: CompanyPriceListSaveAction,
  ) => Promise<void> | void;
}

export interface UseCompanyPriceListsReturnType {
  // State
  entries: Ref<CompanyPriceListEntry[]>;
  /** The entries the table shows: all but those marked for deletion. */
  visibleEntries: ComputedRef<CompanyPriceListEntry[]>;
  hasChanges: ComputedRef<boolean>;
  /** Whether the company's lists have been merged in at least once. */
  loaded: Ref<boolean>;

  // Methods
  merge: (lists: CustomerPriceList[]) => string[];
  addDraft: (
    slot: CompanyPriceListSlot,
    start?: CompanyPriceListDraftStart,
  ) => string;
  loadSource: (
    sourceId: string,
  ) => Promise<{ content: PriceListContent; exVat: boolean }>;
  removeDraft: (key: string) => void;
  markForDeletion: (key: string) => void;
  seedFor: (
    slot: CompanyPriceListSlot & Pick<CompanyPriceListEntry, 'exVat'>,
  ) => ProductPriceListCreate;
  save: () => Promise<boolean>;
}

// Rules and the selection come back, so an editor can re-seed rule `_id`s.
const SAVE_OPTIONS: ProductPriceListApiOptions = {
  fields: ['rules', 'selectionquery'],
};

const serverFields = (list: CustomerPriceList) => ({
  saved: list,
  channel: String(list.channel),
  currency: list.currency,
  active: list.active,
  readOnly: list.readOnly,
  productCount: list.productCount,
});

/**
 * The company's own price lists on its Pricing tab — saved ones and unsaved
 * drafts — and the "Save company" step that saves them before the company.
 */
export function useCompanyPriceLists({
  companyId,
  company,
  onSaved,
}: UseCompanyPriceListsOptions): UseCompanyPriceListsReturnType {
  const { productApi } = useGeinsRepository();
  const { batchQueryNoPagination } = useBatchQuery();
  const accountStore = useAccountStore();
  const { geinsLogError } = useGeinsLog(
    'composables/customers/useCompanyPriceLists',
  );

  const entries = ref<CompanyPriceListEntry[]>([]);
  const visibleEntries = computed(() =>
    entries.value.filter((entry) => !entry.markedForDeletion),
  );
  const hasChanges = computed(() =>
    entries.value.some(isCompanyPriceListEntryDirty),
  );
  const loaded = ref(false);

  /**
   * Takes in the company's own lists after a load or reload. Entries keep their
   * unsaved switch change, content and deletion mark; drafts stay. Only a new
   * `useCompanyPriceLists` (a page load) starts clean. Returns the keys of entries
   * whose list is gone (e.g. taken over by an ERP import), so their sub-page
   * can close.
   */
  const merge = (lists: CustomerPriceList[]): string[] => {
    const removed = entries.value
      .filter(
        (entry) =>
          entry.saved && !lists.some((list) => list._id === entry.saved?._id),
      )
      .map((entry) => entry.key);
    const saved = lists.map((list) => {
      const entry = entries.value.find((e) => e.saved?._id === list._id);
      if (!entry) {
        return { key: list._id, ...serverFields(list), contentDirty: false };
      }
      const toggled = entry.active !== entry.saved?.active;
      const active = entry.active;
      Object.assign(entry, serverFields(list));
      if (toggled && !list.readOnly) entry.active = active;
      return entry;
    });
    entries.value = [...saved, ...entries.value.filter((e) => !e.saved)];
    loaded.value = true;
    return removed;
  };

  /** Adds an unsaved draft; with `content` (a list it starts from) that content creates it. */
  const addDraft = (
    { channel, currency }: CompanyPriceListSlot,
    { active = true, content, exVat }: CompanyPriceListDraftStart = {},
  ): string => {
    const key = `draft-${generateInternalId()}`;
    entries.value.push({
      key,
      channel,
      currency,
      active,
      readOnly: false,
      productCount: 0,
      content,
      contentDirty: !!content,
      ...(exVat !== undefined && { exVat }),
    });
    return key;
  };

  /**
   * The start of a draft based on the list `sourceId`: its rules, selection and
   * manual rows (`companyPriceListContentFromSource`) and its `exVat`. Throws
   * when either read fails; neither shows a toast, so the caller shows why.
   */
  const loadSource = async (sourceId: string) => {
    const [source, rows] = await Promise.all([
      productApi.priceList.get(
        sourceId,
        { fields: ['rules', 'selectionquery'] },
        { suppressErrorToast: true },
      ),
      productApi.priceList
        .id(sourceId)
        .query(
          batchQueryNoPagination.value,
          { fields: ['products'] },
          { suppressErrorToast: true },
        ),
    ]);
    return {
      content: companyPriceListContentFromSource(source, rows.items ?? []),
      exVat: source.exVat,
    };
  };

  const removeDraft = (key: string) => {
    entries.value = entries.value.filter((e) => e.saved || e.key !== key);
  };

  /** Hides a saved list until "Save company" deletes it. A draft is removed instead. */
  const markForDeletion = (key: string) => {
    const entry = entries.value.find((e) => e.key === key);
    if (entry?.saved && !entry.readOnly) entry.markedForDeletion = true;
  };

  const createOptions = ({
    channel,
    currency,
    exVat,
  }: CompanyPriceListSlot & Pick<CompanyPriceListEntry, 'exVat'>) => {
    const { name, externalId, channels = [] } = toValue(company);
    return {
      companyId: toValue(companyId),
      companyName: name ?? '',
      externalId,
      channel,
      // Lists in two channels would otherwise share a name and identifier.
      channelName:
        channels.length > 1
          ? accountStore.getChannelNameById(channel)
          : undefined,
      currency,
      exVat,
    };
  };

  const seedFor: UseCompanyPriceListsReturnType['seedFor'] = (slot) =>
    companyPriceListCreateBody(createOptions(slot));

  const saveEntry = async (entry: CompanyPriceListEntry) => {
    const { saved: list, active, contentDirty } = entry;
    const action = list
      ? getCompanyPriceListSaveAction(list, active, contentDirty)
      : 'create';
    if (action === 'none') return;
    const content = contentDirty ? entry.content : undefined;
    const saved = list
      ? ((await productApi.priceList.update(
          list._id,
          companyPriceListUpdateBody(list, active, content),
          SAVE_OPTIONS,
        )) ?? (await productApi.priceList.get(list._id, SAVE_OPTIONS)))
      : await productApi.priceList.create(
          companyPriceListCreateBody({
            ...createOptions(entry),
            active,
            content,
          }),
          SAVE_OPTIONS,
        );
    Object.assign(entry, serverFields(saved), { contentDirty: false });
    // The list is saved either way, so a failing follow-up (an editor re-seed,
    // a counts refresh) mustn't stop the rest of the save.
    try {
      await onSaved?.(entry, saved, action);
    } catch (error) {
      geinsLogError('error after saving company price list:', error);
    }
  };

  /**
   * Deletes the marked lists, then saves the dirty ones one at a time, in table
   * order. Deleting first frees a slot that a new draft may take (a create
   * would answer 409). Stops at the first failure (the global API error toast
   * says why); what was saved before it is clean, so a retry only re-sends the
   * rest.
   */
  const save = async (): Promise<boolean> => {
    for (const entry of entries.value.filter((e) => e.markedForDeletion)) {
      if (!entry.saved || entry.readOnly) continue;
      try {
        await productApi.priceList.delete(entry.saved._id);
      } catch (error) {
        geinsLogError('error deleting company price list:', error);
        return false;
      }
      entries.value = entries.value.filter((e) => e !== entry);
    }
    for (const entry of entries.value) {
      if (!isCompanyPriceListEntryDirty(entry)) continue;
      try {
        await saveEntry(entry);
      } catch (error) {
        geinsLogError('error saving company price list:', error);
        return false;
      }
    }
    return true;
  };

  return {
    entries,
    visibleEntries,
    hasChanges,
    loaded,
    merge,
    addDraft,
    loadSource,
    removeDraft,
    markForDeletion,
    seedFor,
    save,
  };
}
