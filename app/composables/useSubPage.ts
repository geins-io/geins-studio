import type { EntityBase } from '#shared/types';
import type { LocationQueryRaw } from 'vue-router';

/** A row with a sub-page: a saved record, or a draft Save hasn't created yet. */
export interface SubPageEntry {
  /** Stable: a draft keeps its key once Save creates it. */
  key: string;
  saved?: Pick<EntityBase, '_id'>;
}

export interface UseSubPageOptions<T extends SubPageEntry> {
  /** The query parameter that holds the open sub-page's id, e.g. `rep`. */
  param: string;
  /** Index of the tab the sub-page belongs to (`?tab=`). */
  tab: number;
  /** The entries that can be opened. One that drops out closes its sub-page. */
  entries: MaybeRefOrGetter<T[]>;
  /** Turns true once the entries are in. Until then an unknown id stays in the URL. */
  loaded: MaybeRefOrGetter<boolean>;
}

export interface UseSubPageReturnType<T extends SubPageEntry> {
  /** The open entry's key; `undefined` while the list shows. */
  activeKey: ComputedRef<string | undefined>;
  /** Every entry opened so far, to keep mounted so its unsaved edits survive. */
  openedEntries: ComputedRef<T[]>;
  open: (key: string) => Promise<void>;
  close: () => Promise<void>;
}

/**
 * A sub-page inside an entity page's tab (a sales rep, a company price list),
 * opened from a list and held in the URL: `?tab=1&rep=<id>`. The URL alone
 * decides what is open, so Back, Forward, a reload and a pasted link all work.
 */
export function useSubPage<T extends SubPageEntry>({
  param,
  tab,
  entries,
  loaded,
}: UseSubPageOptions<T>): UseSubPageReturnType<T> {
  const route = useRoute();
  const router = useRouter();

  const urlId = (entry: T) => entry.saved?._id ?? entry.key;

  const idInUrl = computed(() => {
    const value = route.query[param];
    return (Array.isArray(value) ? value[0] : value) || undefined;
  });
  const onTab = computed(() => Number(route.query.tab ?? 0) === tab);
  const activeEntry = computed(() =>
    onTab.value && idInUrl.value
      ? toValue(entries).find(
          (entry) =>
            urlId(entry) === idInUrl.value || entry.key === idInUrl.value,
        )
      : undefined,
  );
  const activeKey = computed(() => activeEntry.value?.key);

  const openedKeys = ref<string[]>([]);
  watch(
    activeKey,
    (key) => {
      if (key && !openedKeys.value.includes(key)) openedKeys.value.push(key);
    },
    { immediate: true },
  );
  const openedEntries = computed(() =>
    toValue(entries).filter((entry) => openedKeys.value.includes(entry.key)),
  );

  // vue-router leaves a parameter set to `undefined` out of the URL.
  const locationWith = (query: LocationQueryRaw) => ({
    path: route.path,
    query: { ...route.query, ...query },
  });

  // Tab and id go in one navigation: two at once cancel each other.
  const open = async (key: string) => {
    const entry = toValue(entries).find((e) => e.key === key);
    if (!entry || key === activeKey.value) return;
    await router.push(
      locationWith({
        tab: tab ? String(tab) : undefined,
        [param]: urlId(entry),
      }),
    );
  };

  const close = async () => {
    const list = router.resolve(locationWith({ [param]: undefined }));
    // Opened from the list: step back to it, or Back would stop on it twice.
    if (router.options.history.state.back === list.fullPath) {
      await new Promise<void>((resolve) => {
        const stop = router.afterEach(() => {
          stop();
          resolve();
        });
        router.back();
      });
    }
    // Not opened from the list, or that entry has since become another tab
    // (`history.state.back` is only written when the sub-page is pushed).
    if (router.currentRoute.value.fullPath !== list.fullPath) {
      await router.replace(list);
    }
  };

  // A left page stays mounted until the next one is ready, so a late load or
  // save here mustn't navigate: it would pull the user back.
  let headingTo = route.path;
  const stopBefore = router.beforeEach((to) => {
    headingTo = to.path;
  });
  const stopAfter = router.afterEach((_to, from, failure) => {
    if (failure) headingTo = from.path;
  });
  onScopeDispose(() => {
    stopBefore();
    stopAfter();
  });

  // The parameter stays only while it opens something, and a draft's key makes
  // way for the id Save gives it.
  const expectedId = computed(
    () => activeEntry.value && urlId(activeEntry.value),
  );
  watch(
    [idInUrl, expectedId, onTab, () => toValue(loaded)],
    ([id, expected, isOnTab, isLoaded]) => {
      if (headingTo !== route.path || !id || id === expected) return;
      if (!expected && isOnTab && !isLoaded) return;
      router.replace(locationWith({ [param]: expected }));
    },
  );

  return { activeKey, openedEntries, open, close };
}
