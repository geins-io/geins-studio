<script setup lang="ts" generic="TData extends Record<string, any>, TValue">
import {
  FlexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  getExpandedRowModel,
  useVueTable,
} from '@tanstack/vue-table';
import { useDebounceFn } from '@vueuse/core';
import { TableMode } from '#shared/types';
import type { TableDataSource } from '#shared/types';
import { keepLockedSelection } from '#shared/utils/table-selection';
import type {
  ColumnDef,
  ColumnFiltersState,
  PaginationState,
  RowSelectionState,
  SortingState,
  VisibilityState,
  ColumnOrderState,
  ColumnPinningState,
  Column,
  ExpandedState,
  Row,
} from '@tanstack/vue-table';
import type { Component, Ref } from 'vue';
import {
  LucideSearchX,
  LucideCircleSlash,
  LucideCircleAlert,
} from '#components';

const props = withDefaults(
  defineProps<{
    columns: ColumnDef<TData, TValue>[];
    data: TData[];
    entityKey?: string;
    idColumn?: string;
    pageSize?: number;
    loading?: boolean;
    searchableFields?: Array<keyof TData>;
    mode?: TableMode;
    maxHeight?: string;
    showSearch?: boolean;
    pinnedState?: ColumnPinningState | null;
    selectedIds?: string[];
    /**
     * Rows it refuses are locked: their checkbox shows their selection,
     * disabled, and select all and clear leave them as they are. Only
     * `selectedIds` changes them.
     */
    canSelectRow?: (row: TData) => boolean;
    emptyText?: string;
    emptyDescription?: string;
    emptyFilteredText?: string;
    emptyFilteredDescription?: string;
    emptyIcon?: Component;
    showEmptyActions?: boolean;
    error?: boolean;
    onRetry?: () => void;
    initVisibilityState?: VisibilityState;
    /** Bump when the default columns change, so saved column options reset to them. */
    columnsVersion?: number;
    initSortingState?: SortingState;
    enableExpanding?: boolean;
    getSubRows?: (row: TData) => TData[] | undefined;
    dimInactiveRows?: boolean;
    dataSource?: TableDataSource;
    /** Server total (`totalItemCount`); drives the counter and page count. */
    rowCount?: number;
    /** External filters are active — shows the filtered empty state. */
    filtered?: boolean;
    pageSizes?: number[];
    /**
     * Client mode: stay on the page when `data` changes, e.g. after a row is
     * removed. More rows, a search or a new sort still start from page 1.
     */
    keepPage?: boolean;
  }>(),
  {
    entityKey: 'row',
    idColumn: '_id',
    pageSize: 30,
    loading: false,
    searchableFields: () => ['_id', 'name'],
    showSearch: false,
    showEmptyActions: true,
    mode: TableMode.Advanced,
    enableExpanding: false,
    dimInactiveRows: false,
    dataSource: 'client',
    filtered: false,
    keepPage: false,
    pageSizes: () => [30, 60, 120, 240],
    pinnedState: () => ({
      left: ['select'],
      right: ['actions'],
    }),
  },
);

const pinnedState = toRef(props, 'pinnedState');

const emit = defineEmits({
  selection: (selection: TData[]): TData[] => selection,
  'update:selectedIds': (ids: string[]) => Array.isArray(ids),
  'clear-filters': () => true,
});

// Server mode: the parent owns page, sort and search (bind to `useListQuery`).
const paginationModel = defineModel<PaginationState>('pagination');
const sortingModel = defineModel<SortingState>('sorting', {
  default: () => [],
});
const searchModel = defineModel<string>('search', { default: '' });

const serverMode = props.dataSource === 'server';

const { t } = useI18n();
const showSearch =
  props.mode === TableMode.Advanced ? ref(true) : ref(props.showSearch);

// Minimal and compact modes: disable column pinning
const pinnedStateOverride = computed(() => {
  if (props.mode === TableMode.Minimal || props.mode === TableMode.Compact) {
    return { left: [] as string[], right: [] as string[] };
  }
  return undefined;
});

/**
 * Setup table state
 */
const sorting: Ref<SortingState> = serverMode
  ? sortingModel
  : ref<SortingState>([]);
if (!serverMode) {
  watch(
    () => props.loading,
    (loading) => {
      if (
        !loading &&
        sorting.value.length === 0 &&
        props.initSortingState?.length
      ) {
        sorting.value = props.initSortingState;
      }
    },
    { immediate: true },
  );
}
// An unbound `v-model:pagination` still needs a state for TanStack to update.
const serverPagination = computed<PaginationState>({
  get: () =>
    paginationModel.value ?? { pageIndex: 0, pageSize: props.pageSize },
  set: (value) => (paginationModel.value = value),
});
const columnFilters = ref<ColumnFiltersState>([]);
// Server mode searches on every keystroke; `useListQuery` owns the debounce.
const globalFilter: Ref<string> = serverMode ? searchModel : ref('');
const searchInput: Ref<string> = serverMode ? searchModel : ref('');
const expanded = ref<ExpandedState>({});

const { getSkeletonColumns, getSkeletonData } = useSkeleton();
// Built once: TanStack queues a page index reset whenever `data` is a new array,
// and the reset re-renders the table, so a fresh skeleton per read never settles.
const skeletonData = getSkeletonData<TData>();
const skeletonColumns = getSkeletonColumns<TData>(skeletonData);

const tableMaximized = useState<boolean>('table-maximized', () => false);
const advancedMode = computed(() => props.mode === TableMode.Advanced);
const simpleMode = computed(() => props.mode === TableMode.Simple);
const minimalMode = computed(() => props.mode === TableMode.Minimal);
const compactMode = computed(() => props.mode === TableMode.Compact);
// Every row on one page, no pager and no sorting
const unpagedMode = computed(() => minimalMode.value || compactMode.value);

if (!serverMode) {
  const debouncedSearch = useDebounceFn((value: string) => {
    globalFilter.value = value;
  }, 300);
  watch(searchInput, (newValue) => {
    debouncedSearch(newValue);
  });
}

if (import.meta.dev && serverMode) {
  const { geinsLogWarn } = useGeinsLog('components/TableView.vue');
  if (props.enableExpanding)
    geinsLogWarn('expanding rows are not supported with dataSource="server"');
  if (minimalMode.value)
    geinsLogWarn('TableMode.Minimal is not supported with dataSource="server"');
}

// Client mode: what was on screen when `loading` last turned on. The parent may
// have filtered `data` already, so a reload keeps these rows until it's done.
interface SettledRows {
  rows: TData[];
  /** Rows, or a filter's empty result: a reload dims it instead of a skeleton. */
  keep: boolean;
}
const settled = computed<SettledRows | undefined>((previous) =>
  props.loading
    ? previous
    : {
        rows: props.data,
        keep: props.data.length > 0 || (props.filtered && !props.error),
      },
);

const showSkeleton = computed(
  () =>
    props.loading &&
    (serverMode ? props.data.length === 0 : !settled.value?.keep),
);
const refetching = computed(() => props.loading && !showSkeleton.value);
const { dimmed } = useRefetchDim(refetching);
const tableData = computed(() => {
  if (showSkeleton.value) return skeletonData;
  return serverMode ? props.data : (settled.value?.rows ?? props.data);
});

onUnmounted(() => {
  tableMaximized.value = false;
});

/**
 * Setup row selection
 **/
const rowsSelectable = computed(() =>
  props.columns.some((column) => column.id === 'select'),
);
const rowSelectionFrom = (ids?: string[] | null): RowSelectionState =>
  Object.fromEntries((ids ?? []).map((id) => [id, true]));
const rowSelection = ref<RowSelectionState>(
  rowSelectionFrom(props.selectedIds),
);
watch(
  () => props.selectedIds,
  (newSelectedIds) => {
    if (!newSelectedIds) {
      return;
    }
    rowSelection.value = rowSelectionFrom(newSelectedIds);
    if (serverMode) {
      syncSelectedRows();
      emitServerSelection();
    }
  },
);

/**
 * Server mode: row models only hold the current page, so selected rows are
 * kept here across pages, in selection order. `undefined` = selected (e.g.
 * seeded via `selectedIds`) but its row hasn't been loaded yet.
 */
const selectedRows = new Map<string, TData | undefined>();
const rowIdOf = (row: TData) => String(row[props.idColumn as keyof TData]);
const selectedCount = ref(0);

// Loaded rows only: in server mode a locked row on another page isn't known.
const lockedRowIds = () =>
  table
    .getCoreRowModel()
    .flatRows.filter((row) => !row.getCanSelect())
    .map((row) => row.id);

const syncSelectedRows = () => {
  const ids = Object.keys(rowSelection.value).filter(
    (id) => rowSelection.value[id],
  );
  const idSet = new Set(ids);
  for (const id of selectedRows.keys()) {
    if (!idSet.has(id)) selectedRows.delete(id);
  }
  for (const id of ids) {
    if (!selectedRows.has(id)) selectedRows.set(id, undefined);
  }
  // Re-setting an existing key keeps its place, so order is preserved.
  for (const row of props.data) {
    const id = rowIdOf(row);
    if (selectedRows.has(id)) selectedRows.set(id, row);
  }
  selectedCount.value = selectedRows.size;
};

// Deduped on the loaded ids, so a parent echoing `selectedIds` back can't loop.
const loadedSelectedRows = () =>
  [...selectedRows.values()].filter((row): row is TData => row !== undefined);
let lastEmittedSelection: string | undefined;
const emitServerSelection = () => {
  const loaded = loadedSelectedRows();
  const signature = JSON.stringify(loaded.map(rowIdOf));
  if (signature === lastEmittedSelection) return;
  lastEmittedSelection = signature;
  emit('selection', loaded);
};

if (serverMode) {
  syncSelectedRows();
  // Like client mode, no emit for the initial seed; only for later changes.
  lastEmittedSelection = JSON.stringify(loadedSelectedRows().map(rowIdOf));
  watch(
    () => props.data,
    () => {
      syncSelectedRows();
      emitServerSelection();
    },
  );
}

// Both column cookies are written on the first visit and the saved order holds
// only the columns visible then, so new defaults reach saved users only under
// new cookie names.
const columnsCookieName = (prefix: string) =>
  props.columnsVersion ? `${prefix}-v${props.columnsVersion}` : prefix;

/**
 * Setup column visibility
 **/
const columnVisibilityCookie = advancedMode.value
  ? useUserRouteCookie<VisibilityState>(columnsCookieName('geins-cols'), {
      default: () => props.initVisibilityState || {},
    })
  : ref(props.initVisibilityState || {});
const columnVisibility = ref(
  advancedMode.value && Object.keys(columnVisibilityCookie.value).length
    ? columnVisibilityCookie.value
    : props.initVisibilityState || {},
);
const updateVisibilityCookie = () => {
  if (advancedMode.value) {
    columnVisibilityCookie.value = columnVisibility.value;
  }
};
watch(columnVisibility, updateVisibilityCookie, { deep: true });

// TanStack shows a column missing from the visibility state, so a saved
// state from before a field existed would show it. A saved choice still wins.
watch(
  () => props.columns,
  (columns) => {
    const unset = columns.filter(
      (col) =>
        col.meta?.defaultHidden &&
        col.id &&
        !(col.id in columnVisibility.value),
    );
    if (!unset.length) return;
    columnVisibility.value = {
      ...columnVisibility.value,
      ...Object.fromEntries(unset.map((col) => [col.id, false])),
    };
  },
  { immediate: true },
);

/**
 * Setup column order
 **/
const columnOrderCookie = advancedMode.value
  ? useUserRouteCookie<ColumnOrderState>(columnsCookieName('geins-order'), {
      default: () => [],
    })
  : ref([]);
const columnOrder = ref(advancedMode.value ? columnOrderCookie.value : []);
const updateSortingCookie = () => {
  if (advancedMode.value) {
    columnOrderCookie.value = columnOrder.value;
  }
};
watch(columnOrder, updateSortingCookie, { deep: true });

/**
 * Handle pinned columns
 **/

const getCellClasses = (
  column: Column<TData>,
  header: boolean = false,
  lastRow: boolean = false,
) => {
  const isPinned = column.getIsPinned();
  const isLastLeftPinnedColumn =
    isPinned === 'left' && column.getIsLastColumn('left');
  const isFirstRightPinnedColumn =
    isPinned === 'right' && column.getIsFirstColumn('right');

  const colsPinnedToLeft = columnPinningState.value.left || [];
  const noBorderLeftClass = (() => {
    switch (colsPinnedToLeft.length) {
      case 1:
        return 'nth-2:border-0';
      case 2:
        return 'nth-3:border-0';
      case 3:
        return 'nth-4:border-0';
      default:
        return '';
    }
  })();

  if (isPinned) {
    const zIndex = header ? 'z-40' : 'z-20';
    const shadow = isLastLeftPinnedColumn
      ? '[&>div]:shadow-only-right'
      : isFirstRightPinnedColumn
        ? '[&>div]:shadow-only-left border-l-0 [&>div]:border-l-0'
        : '';
    const afterStyles = !lastRow
      ? `after:absolute after:${isPinned}-0 after:-bottom-px after:bg-border after:h-px after:w-full after:z-50`
      : '';
    return `bg-card sticky border-0 [&:first-child>div]:border-l-0 [&>div]:border-l ${zIndex} ${shadow} ${afterStyles}`;
  }
  return `relative ${noBorderLeftClass}`;
};

// Sticky cells need a solid fill, since other columns scroll under them, so they
// hide the row's own. This is `TableRow`'s selected `bg-muted/50` over the card.
const getPinnedFillClasses = (column: Column<TData>, selected: boolean) =>
  column.getIsPinned()
    ? `transition-colors ${selected ? 'bg-[color-mix(in_srgb,var(--muted)_50%,var(--card))]' : ''}`
    : '';

const pinnedStyles = computed(() => {
  return (column: Column<TData>) => {
    const isPinned = column.getIsPinned();
    const isFirstRightPinnedColumn =
      isPinned === 'right' && column.getIsFirstColumn('right');

    const subtractWidth = isFirstRightPinnedColumn ? 1 : 0;

    const width = column.getSize() - subtractWidth;

    if (isPinned) {
      const position =
        isPinned === 'left'
          ? column.getStart('left')
          : column.getAfter('right');

      // The offsets assume every pinned column renders at exactly getSize();
      // auto table layout would otherwise shrink cells with narrow content
      // (text, not inputs) and leave gaps between the sticky columns.
      return {
        [isPinned]: `${position}px`,
        width: `${width}px`,
        minWidth: `${width}px`,
        maxWidth: `${width}px`,
      };
    }
    return { width: width ? `${width}px` : undefined };
  };
});

// Remove select and actions columns from pinned state if not present in columns
const columnPinningState = computed(() => {
  // Minimal mode: no column pinning
  if (pinnedStateOverride.value) {
    return pinnedStateOverride.value;
  }
  const left =
    pinnedState.value?.left?.filter((id) =>
      props.columns.some((column) => column.id === id),
    ) || [];
  const right =
    pinnedState.value?.right?.filter((id) =>
      props.columns.some((column) => column.id === id),
    ) || [];
  return { left, right };
});

// Setup table
const table = useVueTable({
  getRowId: (row: TData) => String(row[props.idColumn as keyof TData]),
  get data() {
    return tableData.value;
  },
  get columns() {
    return showSkeleton.value ? skeletonColumns : props.columns;
  },
  get rowCount() {
    return serverMode ? props.rowCount : undefined;
  },
  manualPagination: serverMode,
  autoResetPageIndex: props.keepPage && !serverMode ? false : undefined,
  manualSorting: serverMode,
  manualFiltering: serverMode,
  // The backend sorts by a single field.
  enableMultiSort: serverMode ? false : undefined,
  getCoreRowModel: getCoreRowModel(),
  getPaginationRowModel:
    !unpagedMode.value && !serverMode ? getPaginationRowModel() : undefined,
  getSortedRowModel:
    !unpagedMode.value && !serverMode ? getSortedRowModel() : undefined,
  getExpandedRowModel: props.enableExpanding
    ? getExpandedRowModel()
    : undefined,
  getSubRows: props.enableExpanding ? props.getSubRows : undefined,
  globalFilterFn: props.enableExpanding
    ? (row, columnId, filterValue) => {
        // Custom global filter for hierarchical data
        const search = String(filterValue).toLowerCase();

        // Check if any searchable field in the current row matches
        const rowMatches =
          props.searchableFields?.some((field) => {
            const value = row.original[field];
            return (
              value != null && String(value).toLowerCase().includes(search)
            );
          }) ?? false;

        if (rowMatches) return true;

        // If this is a parent row, check if any of its children match
        // This ensures parent rows are kept when children match
        if (row.subRows && row.subRows.length > 0) {
          return row.subRows.some((subRow) => {
            return props.searchableFields?.some((field) => {
              const value = subRow.original[field];
              return (
                value != null && String(value).toLowerCase().includes(search)
              );
            });
          });
        }

        return false;
      }
    : undefined,
  onSortingChange: (updaterOrValue) => valueUpdater(updaterOrValue, sorting),
  onColumnFiltersChange: (updaterOrValue) =>
    valueUpdater(updaterOrValue, columnFilters),
  getFilteredRowModel: serverMode ? undefined : getFilteredRowModel(),
  onGlobalFilterChange: (updaterOrValue) =>
    valueUpdater(updaterOrValue, globalFilter),
  getColumnCanGlobalFilter: (column) => {
    // Only allow global filtering on columns specified in searchableFields
    return props.searchableFields?.includes(column.id) ?? false;
  },
  // Undefined in client mode, so TanStack keeps pagination internal.
  onPaginationChange: serverMode
    ? (updaterOrValue) => valueUpdater(updaterOrValue, serverPagination)
    : undefined,
  onColumnVisibilityChange: (updaterOrValue) => {
    valueUpdater(updaterOrValue, columnVisibility);
  },
  onColumnPinningChange: (updaterOrValue) =>
    valueUpdater(updaterOrValue, columnPinningState),
  // Skeleton rows aren't `TData`, so the parent's check never sees them.
  enableRowSelection: (row) =>
    showSkeleton.value || (props.canSelectRow?.(row.original) ?? true),
  onRowSelectionChange: (updaterOrValue) => {
    // The kept rows may be gone after the reload, and would stay selected unseen.
    if (!serverMode && refetching.value) return;
    const previous = rowSelection.value;
    valueUpdater(updaterOrValue, rowSelection);
    if (props.canSelectRow) {
      rowSelection.value = keepLockedSelection(
        previous,
        rowSelection.value,
        lockedRowIds(),
      );
    }

    if (serverMode) {
      syncSelectedRows();
      emit('update:selectedIds', [...selectedRows.keys()]);
      emitServerSelection();
    } else if (props.enableExpanding && props.getSubRows) {
      // For expanding tables, getSelectedRowModel() doesn't include child rows properly
      // We need to manually collect all selected rows from the full hierarchy
      const collectSelectedRows = (rows: Row<unknown>[]): Row<unknown>[] => {
        const selected: Row<unknown>[] = [];
        for (const row of rows) {
          if (row.getIsSelected()) {
            selected.push(row);
          }
          // Recursively check subRows
          if (row.subRows && row.subRows.length > 0) {
            selected.push(...collectSelectedRows(row.subRows));
          }
        }
        return selected;
      };

      const allRows = table.getCoreRowModel().rows;
      const selectedRows = collectSelectedRows(allRows);

      // Only emit leaf rows (children that cannot expand)
      const leafRows = selectedRows.filter((row) => !row.getCanExpand());

      emit('selection', leafRows.map((row) => row.original) as TData[]);
    } else {
      // Flat table: use standard selection model
      emit(
        'selection',
        table.getSelectedRowModel().rows.map((row) => row.original),
      );
    }
  },
  onColumnOrderChange: (updaterOrValue) =>
    valueUpdater(updaterOrValue, columnOrder),
  onExpandedChange: props.enableExpanding
    ? (updaterOrValue) => valueUpdater(updaterOrValue, expanded)
    : undefined,
  state: {
    // Undefined falls back to TanStack's internal state (client mode).
    get pagination() {
      return serverMode ? serverPagination.value : undefined;
    },
    get sorting() {
      return sorting.value;
    },
    get columnFilters() {
      return columnFilters.value;
    },
    get globalFilter() {
      return globalFilter.value;
    },
    get columnVisibility() {
      return columnVisibility.value;
    },
    get rowSelection() {
      return rowSelection.value;
    },
    get columnOrder() {
      return columnOrder.value;
    },
    get columnPinning() {
      return columnPinningState.value;
    },
    get expanded() {
      return props.enableExpanding ? expanded.value : {};
    },
  },
  initialState: {
    pagination: {
      pageSize: unpagedMode.value ? 99999 : props.pageSize,
    },
    columnPinning: columnPinningState.value,
  },
  meta: {
    mode: props.mode,
    entityKey: props.entityKey,
  },
});

// The prop is only the initial size in `initialState`; follow later changes.
watch(
  () => props.pageSize,
  (size) => {
    if (!serverMode && !unpagedMode.value) table.setPageSize(size);
  },
);

if (props.keepPage && !serverMode) {
  watch(
    // The rows on screen: during a reload they lag behind `data`.
    [() => tableData.value.length, globalFilter, sorting],
    ([count, filter, sort], [oldCount, oldFilter, oldSort]) => {
      if (count > oldCount || filter !== oldFilter || sort !== oldSort) {
        table.setPageIndex(0);
        return;
      }
      // The last page may have lost its only row.
      const lastPage = Math.max(0, table.getPageCount() - 1);
      if (table.getState().pagination.pageIndex > lastPage)
        table.setPageIndex(lastPage);
    },
    { flush: 'post' },
  );
}

// Auto-expand all rows when searching in expandable tables
watch(
  [globalFilter, () => props.data],
  ([newFilter, _newData], [oldFilter, _oldData]) => {
    if (props.enableExpanding && table) {
      if (newFilter?.trim()) {
        // When search is active, expand all parent rows by building an object with all row IDs set to true
        const allRows = table.getCoreRowModel().rows;
        const expandedState: ExpandedState = {};

        allRows.forEach((row) => {
          if (row.getCanExpand()) {
            expandedState[row.id] = true;
          }
        });

        expanded.value = expandedState;
      } else if (oldFilter?.trim()) {
        // When search is cleared, collapse all rows
        expanded.value = {};
      }
    }
  },
  { immediate: false },
);

/** Deselects every row but locked ones; in server mode, other pages' too. */
const clearSelection = () => table.setRowSelection({});
defineExpose({ clearSelection });

const emptyState = computed(() => {
  const hasActiveFilter =
    globalFilter.value?.trim() !== '' ||
    columnFilters.value.length > 0 ||
    props.filtered;

  return {
    isFiltered: hasActiveFilter,
    title: hasActiveFilter
      ? props.emptyFilteredText ||
        t('no_entity_found', { entityKey: props.entityKey }, 2)
      : props.emptyText || t('no_entity', { entityKey: props.entityKey }, 2),
    description: hasActiveFilter
      ? props.emptyFilteredDescription ||
        t('empty_filtered_description', { entityKey: props.entityKey }, 2)
      : props.emptyDescription ||
        t('empty_description', { entityKey: props.entityKey }, 2),
  };
});

const clearFilters = () => {
  searchInput.value = '';
  globalFilter.value = '';
  columnFilters.value = [];
  // Filters outside the table (see `filtered`) belong to the parent.
  emit('clear-filters');
};

// Server mode searches whatever the backend searches, not `searchableFields`.
const hasSearchableColumns = computed(() => {
  return (
    serverMode || (props.searchableFields && props.searchableFields.length > 0)
  );
});
</script>

<template>
  <div
    v-if="showSearch"
    :class="
      cn(
        'mb-3 flex origin-top transform items-center gap-2 transition-transform',
        $slots.toolbar && 'flex-wrap @2xl:flex-nowrap',
        `${tableMaximized ? 'scale-y-0' : ''}`,
      )
    "
  >
    <div
      v-if="hasSearchableColumns"
      :class="`relative w-full ${advancedMode ? '@2xl:max-w-sm' : ''}`"
      data-test="table-search"
    >
      <Input
        class="w-full pl-8"
        :placeholder="$t('filter_entity', { entityKey }, 2)"
        :model-value="searchInput"
        @update:model-value="searchInput = String($event)"
      />
      <span
        class="absolute inset-y-0 start-0 flex items-center justify-center px-3"
      >
        <LucideSearch class="text-foreground size-4" />
      </span>
    </div>

    <!-- Wraps below the search on narrow containers; the bar scrolls itself. -->
    <div
      v-if="$slots.toolbar"
      class="w-full min-w-0 @2xl:w-auto @2xl:flex-1"
      data-test="table-toolbar"
    >
      <slot name="toolbar" />
    </div>

    <TableColumnToggle v-if="advancedMode && columns?.length" :table="table" />
  </div>
  <div
    :class="
      cn(
        'table-view',
        `${advancedMode ? 'table-view--advanced' : ''}`,
        `${minimalMode ? 'table-view--minimal' : ''}`,
        `${compactMode ? 'table-view--compact' : ''}`,
        `${tableMaximized ? 'table-view--maximized' : ''}`,
        `${advancedMode && !tableMaximized ? '-mt-40' : ''}`,
      )
    "
    :aria-busy="refetching || undefined"
  >
    <Table
      :style="maxHeight ? { maxHeight } : {}"
      :class="
        cn('transition-opacity', dimmed && 'pointer-events-none opacity-60')
      "
    >
      <TableHeader v-if="table.getRowModel().rows?.length">
        <TableRow
          v-for="headerGroup in table.getHeaderGroups()"
          :key="headerGroup.id"
          class="hover:bg-card"
        >
          <TableHead
            v-for="header in headerGroup.headers"
            :key="header.id"
            :class="
              cn(
                `z-30 ${getCellClasses(header.column, true)} table-view__header`,
                `${simpleMode || minimalMode ? 'bg-background' : ''}`,
                header.column.columnDef.meta?.highlight &&
                  'table-view__header--highlight',
              )
            "
            :style="pinnedStyles(header.column)"
          >
            <FlexRender
              v-if="!header.isPlaceholder"
              :render="header.column.columnDef.header"
              :props="header.getContext()"
            />
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <template v-if="table.getRowModel().rows?.length">
          <TableRow
            v-for="row in table.getRowModel().rows"
            :key="row.id"
            :data-state="row.getIsSelected() ? 'selected' : undefined"
            :data-is-child="row.depth > 0 ? 'true' : undefined"
          >
            <TableCell
              v-for="cell in row.getVisibleCells()"
              :key="cell.id"
              :class="
                cn(
                  `${getCellClasses(cell.column, false, row.index === table.getRowModel().rows.length - 1)}`,
                  getPinnedFillClasses(cell.column, row.getIsSelected()),
                  props.dimInactiveRows &&
                    (row.original as Record<string, unknown>).active ===
                      false &&
                    !cell.column.columnDef.meta?.skipInactiveDim
                    ? 'opacity-50'
                    : '',
                  cell.column.columnDef.meta?.highlight &&
                    'bg-background font-semibold',
                )
              "
              :style="pinnedStyles(cell.column)"
            >
              <FlexRender
                :render="cell.column.columnDef.cell"
                :props="cell.getContext()"
              />
            </TableCell>
          </TableRow>
        </template>
        <template v-else>
          <TableRow class="hover:bg-transparent">
            <TableCell :colspan="columns.length" class="p-0">
              <!-- Error empty state -->
              <Empty v-if="error">
                <EmptyHeader>
                  <EmptyMedia variant="destructive">
                    <LucideCircleAlert />
                  </EmptyMedia>
                  <EmptyTitle>
                    {{ $t('error_fetching_entity', { entityKey }, 2) }}
                  </EmptyTitle>
                  <EmptyDescription>
                    {{ $t('error_empty_description') }}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent v-if="onRetry">
                  <ButtonIcon icon="retry" variant="secondary" @click="onRetry">
                    {{ $t('retry') }}
                  </ButtonIcon>
                </EmptyContent>
              </Empty>
              <!-- Normal empty state -->
              <Empty v-else>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <component
                      :is="
                        emptyState.isFiltered
                          ? LucideSearchX
                          : (emptyIcon ?? LucideCircleSlash)
                      "
                    />
                  </EmptyMedia>
                  <EmptyTitle>{{ emptyState.title }}</EmptyTitle>
                  <EmptyDescription v-if="emptyState.description">
                    {{ emptyState.description }}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent
                  v-if="
                    showEmptyActions &&
                    (emptyState.isFiltered || $slots['empty-actions'])
                  "
                >
                  <div class="gap-2 sm:flex">
                    <slot
                      v-if="$slots['empty-actions'] && !emptyState.isFiltered"
                      name="empty-actions"
                    />
                    <Button
                      v-else-if="emptyState.isFiltered"
                      variant="secondary"
                      @click="clearFilters"
                    >
                      {{ $t('clear_search') }}
                    </Button>
                  </div>
                </EmptyContent>
              </Empty>
            </TableCell>
          </TableRow>
        </template>
      </TableBody>
    </Table>
    <TablePagination
      v-if="!unpagedMode"
      :entity-key="entityKey"
      :rows-selectable="rowsSelectable"
      :selected-count="serverMode ? selectedCount : undefined"
      :table="table"
      :advanced="advancedMode"
      :page-sizes="pageSizes"
    />
    <Button
      v-if="advancedMode"
      variant="ghost"
      size="icon"
      class="border-border bg-card absolute -top-px -right-px z-50 size-6!"
      @click="tableMaximized = !tableMaximized"
    >
      <LucideMaximize2 v-if="!tableMaximized" class="size-3" />
      <LucideMinimize2 v-else class="size-3" />
    </Button>
  </div>
</template>

<style scoped>
/* Minimal mode: remove outer border, padding, and rounding from .table-view wrapper */
.table-view--minimal {
  border: 0;
  border-radius: 0;
  padding-bottom: 0;
  overflow: visible;
}

/* Minimal mode: transparent background, no rounded corners on inner container */
.table-view--minimal :deep([data-slot='table-container']) {
  background: transparent;
  border-radius: 0;
}

/* Minimal mode: remove vertical cell borders */
.table-view--minimal :deep(td[data-slot='table-cell']),
.table-view--minimal :deep(th[data-slot='table-head']) {
  border-left: 0;
}

/* Minimal mode: remove header rounding */
.table-view--minimal :deep(th[data-slot='table-head']:first-child) {
  border-top-left-radius: 0;
}
.table-view--minimal :deep(th[data-slot='table-head']:last-child) {
  border-top-right-radius: 0;
}

/* Minimal mode: no row hover */
.table-view--minimal :deep(tr[data-slot='table-row']:hover) {
  background: transparent;
}

/* Compact mode: the surrounding card is the frame, so no border of its own; it
   fills its parent and scrolls under a sticky header */
.table-view--compact {
  height: 100%;
  border: 0;
  border-radius: 0;
  padding-bottom: 0;
}
.table-view--compact :deep([data-slot='table-container']) {
  background: transparent;
  border-radius: 0;
}
.table-view--compact :deep(td[data-slot='table-cell']),
.table-view--compact :deep(th[data-slot='table-head']) {
  border-left: 0;
  border-radius: 0;
}
/* Line the outer columns up with the card's 20px padding */
.table-view--compact :deep(td[data-slot='table-cell']:first-child > *),
.table-view--compact :deep(th[data-slot='table-head']:first-child > *) {
  padding-left: 1.25rem;
}
.table-view--compact :deep(td[data-slot='table-cell']:last-child > *),
.table-view--compact :deep(th[data-slot='table-head']:last-child > *) {
  padding-right: 1.25rem;
}
</style>
