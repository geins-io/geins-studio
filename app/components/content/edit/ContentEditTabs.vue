<script setup lang="ts">
export interface TabDescriptor {
  label: string;
  error?: boolean;
  /** Shown but not selectable, e.g. a tab that's coming later */
  disabled?: boolean;
  /** Tooltip text, typically why the tab is disabled */
  tooltip?: string;
  /** Lucide icon name shown before the label */
  icon?: string;
}

const props = defineProps<{
  tabs: Array<string | TabDescriptor>;
}>();

const { t } = useI18n();
const { resolveIcon } = useLucideIcon();

const normalizedTabs = computed(() =>
  props.tabs.map((tab) => {
    const descriptor: TabDescriptor =
      typeof tab === 'string' ? { label: tab } : tab;
    return {
      ...descriptor,
      iconComponent: descriptor.icon ? resolveIcon(descriptor.icon) : null,
    };
  }),
);

const currentTab = defineModel<number>('currentTab');
const setCurrentTab = (value: number) => {
  if (normalizedTabs.value[value]?.disabled) return;
  currentTab.value = value;
};

const route = useRoute();
const router = useRouter();

onMounted(() => {
  // Initialize currentTab from route query parameter
  if (route.query?.tab && typeof route.query.tab === 'string') {
    setCurrentTab(parseInt(route.query.tab));
  }
});

// Tab changes replace, but a sub-page pushes, so browser Back and Forward can
// land on an entry with another tab.
watch(
  () => route.query?.tab,
  (tab) => {
    currentTab.value = typeof tab === 'string' ? parseInt(tab) : 0;
  },
);

// Watch for changes on currentTab and update the URL query without pushing a new history entry.
watch(currentTab, async (value) => {
  // Additional safety checks for hot reload
  if (typeof value !== 'number' || value < 0) {
    return;
  }

  try {
    // Get current route state safely
    const currentRoute = unref(route);
    const currentRouter = unref(router);

    // Ensure route and query are available before proceeding
    if (!currentRoute || !currentRoute.query || !currentRouter) {
      return;
    }

    // Wait for next tick to ensure DOM is ready
    await nextTick();

    // Skip no-op navigations: Nuxt's router `afterEach` clears any active fatal
    // error even on a redundant `replace`, so re-writing an unchanged tab param
    // on a 404 page clears the error, re-renders, re-throws — an infinite loop.
    const currentTabParam = Array.isArray(currentRoute.query.tab)
      ? currentRoute.query.tab[0]
      : currentRoute.query.tab;
    const nextTabParam = value === 0 ? undefined : value.toString();
    if ((currentTabParam ?? undefined) === nextTabParam) {
      return;
    }

    // Clone the current query parameters safely
    const query = { ...currentRoute.query };

    // Remove tab parameter if it is 0, or update it otherwise.
    if (value === 0) {
      delete query.tab;
    } else {
      query.tab = value.toString();
    }

    // Replace the current route so that no new history entry is created.
    await currentRouter.replace({ query });
  } catch (error) {
    // Silently ignore errors during hot reload
    if (import.meta.dev) {
      console.warn('Tab navigation update failed during hot reload:', error);
    }
  }
});
</script>

<template>
  <nav class="w-full overflow-auto">
    <TooltipProvider :delay-duration="100">
      <ul class="flex gap-2">
        <li v-for="(tab, index) in normalizedTabs" :key="index">
          <Tooltip :disabled="!tab.tooltip">
            <TooltipTrigger as-child>
              <!-- aria-disabled, not disabled: a disabled button gets no
                   pointer events, so its tooltip would never open -->
              <button
                type="button"
                :aria-disabled="tab.disabled || undefined"
                :class="
                  cn(
                    'text-muted-foreground relative flex items-center gap-1 border-b-4 border-transparent px-1.5 py-0.5 text-xs font-bold whitespace-nowrap transition-colors duration-200 ease-in-out sm:px-3 sm:py-1.5 sm:text-sm',
                    `${currentTab === index ? 'border-foreground text-foreground' : ''}`,
                    tab.disabled && 'cursor-not-allowed opacity-50',
                  )
                "
                @click="setCurrentTab(index)"
              >
                <component
                  :is="tab.iconComponent"
                  v-if="tab.iconComponent"
                  class="size-4"
                  aria-hidden="true"
                />
                {{ tab.label }}
                <span
                  aria-hidden="true"
                  :class="
                    cn(
                      'bg-destructive absolute top-0 right-0 size-1.5 rounded-full transition-opacity duration-150 ease-in-out',
                      tab.error ? 'opacity-100' : 'opacity-0',
                    )
                  "
                />
                <span v-if="tab.error" class="sr-only">
                  {{ t('tab_has_errors') }}
                </span>
              </button>
            </TooltipTrigger>
            <TooltipContent v-if="tab.tooltip">
              {{ tab.tooltip }}
            </TooltipContent>
          </Tooltip>
        </li>
      </ul>
    </TooltipProvider>
  </nav>
</template>
