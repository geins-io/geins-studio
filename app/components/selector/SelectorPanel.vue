<script setup lang="ts" generic="T extends SelectorEntity">
import {
  type SelectorEntity,
  type SelectorList,
  type SelectorMode,
  type SelectorSelectionInternal,
  SelectorEntityType,
  TableMode,
} from '#shared/types';
import type { ColumnDef, Row, Table } from '@tanstack/vue-table';

// PROPS
const props = withDefaults(
  defineProps<{
    selection: SelectorSelectionInternal;
    mode: SelectorMode;
    currency?: string;
    options: SelectorSelectionOption[];
    entityKey: string;
    entities?: T[];
    entityType?: SelectorEntityType;
    /** The caller's own lists, for the options in the `lists` group. */
    lists?: SelectorList[];
    /** What to warn about above Save, going by the unsaved picks. */
    saveWarning?: (selection: SelectorSelectionInternal) => string | undefined;
  }>(),
  {
    entities: () => [],
    entityType: SelectorEntityType.Product,
  },
);

// EMITS
const emit = defineEmits<{
  (event: 'save', selection: SelectorSelectionInternal): void;
}>();

// GLOBALS
const productsStore = useProductsStore();
const { categories, brands } = storeToRefs(productsStore);

const entityKey = toRef(props, 'entityKey');
const entities = toRef(props, 'entities');
const entityType = toRef(props, 'entityType');
/* const type = toRef(props, 'type');
const currency = toRef(props, 'currency');
const mode = toRef(props, 'mode'); */
const entityIsProduct = computed(
  () => entityType.value === SelectorEntityType.Product,
);
const entityIsSku = computed(() => entityType.value === SelectorEntityType.Sku);

const hasMultipleSkus = computed(() => {
  if (!entityIsSku.value) return false;
  return entities.value.some(
    (product) => ((product.skus as T[]) || []).length > 1,
  );
});

const currentSelection = ref<SelectorSelectionInternal>(
  toRef(props, 'selection').value,
);

// WATCH AND KEEP SELECTION IN SYNC
watch(
  () => props.selection,
  (value) => {
    currentSelection.value = value;
  },
  { deep: true },
);

const options = toRef(props, 'options');
const currentOption = ref(options.value?.[0]?.id ?? '');

watch(
  options,
  (value) => {
    // Lists can load while the panel is open: that mustn't move the user.
    if (props.lists && value.some((o) => o.id === currentOption.value)) return;
    currentOption.value = value?.[0]?.id ?? '';
  },
  { deep: true },
);
const currentSelectionGroup = computed(
  () => options.value.find((o) => o.id === currentOption.value)?.group || 'ids',
);
const selectedEntities: ComputedRef<
  {
    _id: string;
    name: string;
    productId?: string | number;
    isCollapsed?: boolean;
  }[]
> = computed(() => {
  switch (currentSelectionGroup.value) {
    case 'categoryIds': {
      const categorySet = new Set(currentSelection.value.categoryIds);
      return categories.value.filter((e) => categorySet.has(e._id));
    }
    case 'brandIds': {
      const brandSet = new Set(currentSelection.value.brandIds);
      return brands.value.filter((e) => brandSet.has(e._id));
    }
    case 'lists': {
      const pickedSet = new Set(
        currentList.value && listPicks.value[currentList.value.id],
      );
      return (currentList.value?.rows ?? []).filter((row) =>
        pickedSet.has(row._id),
      );
    }
    default: {
      const selectionSet = new Set(currentSelection.value.ids);
      if (entityIsSku.value) {
        const selectedSkus: T[] = [];
        entities.value.forEach((product) => {
          if (product.skus === undefined) {
            if (selectionSet.has(product._id)) {
              selectedSkus.push(product);
            }
          } else {
            ((product.skus as T[]) || []).forEach((sku) => {
              if (selectionSet.has(sku._id)) {
                selectedSkus.push(sku);
              }
            });
          }
        });
        return selectedSkus;
      }
      return entities.value.filter((e) => selectionSet.has(e._id));
    }
  }
});
const selectedIds = computed(() => currentSelection.value.ids);

// THE CALLER'S OWN LISTS
const listPicks = computed(() => currentSelection.value.lists ?? {});
const currentList = computed(() =>
  currentSelectionGroup.value === 'lists'
    ? props.lists?.find((list) => list.id === currentOption.value)
    : undefined,
);
const listTickedIds = computed(() =>
  currentList.value
    ? selectorListTickedIds(currentList.value, listPicks.value)
    : [],
);
const isListRowFree = (row: SelectorList['rows'][number]) =>
  !currentList.value ||
  isSelectorListRowFree(currentList.value, row, listPicks.value);
const onListSelection = (rows: SelectorList['rows']) => {
  if (!currentList.value) return;
  currentSelection.value = {
    ...currentSelection.value,
    lists: selectorListPicked(
      currentList.value,
      listPicks.value,
      rows.map((row) => row._id),
    ),
  };
};
const removeFromList = (id: string) => {
  if (!currentList.value) return;
  currentSelection.value = {
    ...currentSelection.value,
    lists: selectorListRemoved(listPicks.value, currentList.value.id, [id]),
  };
};
const warning = computed(() => props.saveWarning?.(currentSelection.value));

// Lists start over on every open, however the panel was closed.
const onOpenChange = (isOpen: boolean) => {
  if (!isOpen || !props.lists) return;
  currentSelection.value = props.selection;
  currentOption.value = options.value[0]?.id ?? '';
};

const selectOption = (id: SelectorSelectionOptionsId) => {
  currentOption.value = id;
};

const searchableFields: Array<keyof T> = [
  '_id',
  'name',
  'articleNumber',
  'productId',
];

// Columns for Entity
const {
  getColumns,
  orderAndFilterColumns,
  addExpandingColumn,
  getBasicCellStyle,
} = useColumns<T>();

let columns: ColumnDef<T>[] = [];
const columnOptions: ColumnOptions<T> = {
  selectable: true,
  columnTitles: {
    _id: entityIsSku.value ? 'Sku id' : 'Id',
  } as Partial<Record<Extract<keyof T, string>, string>>,
};

const setupEntityColumns = () => {
  columns = getColumns(entities.value, columnOptions);

  if (entityIsSku.value) {
    // Only add expander column if at least one product has multiple skus
    if (hasMultipleSkus.value) {
      columns = addExpandingColumn(columns);
    }
    columns = columns.map((col) => {
      if (col.id === 'select') {
        return { ...col, header: () => null };
      }

      if (col.id === '_id') {
        // it is a parent (canexpand) row, show show no value, otherwise, show the id
        return {
          ...col,
          cell: (props: { row: Row<T>; table: Table<T> }) => {
            const { row, table } = props;
            if (row.getCanExpand()) {
              return h('div', {});
            }
            return h(
              'div',
              {
                class: cn(getBasicCellStyle(table)),
              },
              row.getValue('_id'),
            );
          },
        };
      }
      if (col.id === 'productId') {
        return {
          ...col,
          cell: (props: { row: Row<T>; table: Table<T> }) => {
            const { row, table } = props;
            if (row.depth > 0) {
              return h('div', {});
            }
            return h(
              'div',
              {
                class: cn(getBasicCellStyle(table)),
              },
              row.getValue('productId'),
            );
          },
        };
      }

      return col;
    }) as ColumnDef<T>[];
  }

  let columnKeys: ColumnKey<T>[] = [
    'select',
    'thumbnail',
    '_id',
    'name',
    'articleNumber',
  ];

  if (entityIsSku.value) {
    columnKeys = [
      'select',
      'thumbnail',
      'productId',
      '_id',
      'name',
      'articleNumber',
    ];
    // Only include expander if at least one product has multiple skus
    if (hasMultipleSkus.value) {
      columnKeys.unshift('expander');
    }
  }
  columns = orderAndFilterColumns(columns, columnKeys);
};

watch(
  entities,

  () => {
    setupEntityColumns();
  },
  { immediate: true },
);

let categoriesColumns: ColumnDef<Category>[] = [];
let brandsColumns: ColumnDef<Brand>[] = [];
// Columns for categories
const setupCategoryColumns = () => {
  const {
    getColumns: getCategoryColumns,
    orderAndFilterColumns: orderAndFilterCategoryColumns,
  } = useColumns<Category>();
  const columnOptionsCategories: ColumnOptions<Category> = {
    selectable: true,
  };
  categoriesColumns = getCategoryColumns(
    categories.value,
    columnOptionsCategories,
  );
  categoriesColumns = orderAndFilterCategoryColumns(categoriesColumns, [
    'select',
    '_id',
    'name',
  ]);
};

const setupBrandsColumns = () => {
  const {
    getColumns: getBrandColumns,
    orderAndFilterColumns: orderAndFilterBrandColumns,
  } = useColumns<Brand>();
  const columnOptionsBrands: ColumnOptions<Brand> = {
    selectable: true,
  };
  brandsColumns = getBrandColumns(brands.value, columnOptionsBrands);
  brandsColumns = orderAndFilterBrandColumns(brandsColumns, [
    'select',
    '_id',
    'name',
  ]);
};

if (entityIsProduct.value) {
  watch(
    categories,
    () => {
      setupCategoryColumns();
    },
    { immediate: true },
  );
  watch(
    brands,
    () => {
      setupBrandsColumns();
    },
    { immediate: true },
  );
}

const showSelectedList = ref(true);

const getSkuSubRows = (row: T) => {
  return entityIsSku.value ? (row.skus as T[]) || [] : undefined;
};

const onSelection = (selection: { _id?: string }[]) => {
  const ids = selection.map((s) => s._id);
  currentSelection.value = {
    ...currentSelection.value,
    [currentSelectionGroup.value]: ids,
  };
};
const removeSelected = (
  group: 'ids' | 'categoryIds' | 'brandIds',
  id: string,
) => {
  currentSelection.value = {
    ...currentSelection.value,
    [group]: currentSelection.value[group]?.filter((i) => i !== id),
  };
};

const getProductNameByProductId = (productId: string) => {
  const product = entities.value.find((e) => e.productId === productId);
  return product ? product.name : '';
};

const handleSave = () => {
  emit(
    'save',
    props.lists
      ? selectorListsSaved(props.lists, currentSelection.value)
      : currentSelection.value,
  );
};
const handleCancel = () => {
  currentSelection.value = props.selection;
};
</script>
<template>
  <Sheet @update:open="onOpenChange">
    <SheetTrigger as-child>
      <slot />
    </SheetTrigger>
    <SheetContent width="wide">
      <SheetHeader>
        <SheetTitle>{{ $t('entity_selection', { entityKey }) }}</SheetTitle>
        <SheetDescription>
          {{ $t('selector_panel_description') }}
        </SheetDescription>
      </SheetHeader>
      <SheetBody
        class="p-0 max-md:pb-14 md:flex md:h-[calc(100vh-10.1rem)] md:p-0"
      >
        <div class="w-full shrink-0 px-4 pt-3 md:w-42.5 md:py-3">
          <ContentHeading>{{ $t('select_from') }}</ContentHeading>
          <LayoutSidebarNav>
            <LayoutSidebarNavItem
              v-for="option in options"
              :id="option.id"
              :key="option.id"
              :current="option.id === currentOption"
              @click="selectOption(option.id)"
            >
              {{ option.label }}
            </LayoutSidebarNavItem>
          </LayoutSidebarNav>
        </div>
        <div class="@container w-full border-x px-4 py-3">
          <ContentHeading>{{ $t('select') }}</ContentHeading>
          <!-- IDS -->
          <div v-if="currentSelectionGroup === 'ids'">
            <TableView
              :columns="columns"
              :data="entities"
              :entity-key="entityKey"
              :show-search="true"
              :pinned-state="{}"
              :selected-ids="selectedIds"
              max-height="calc(100vh - 20rem)"
              :mode="TableMode.Simple"
              :searchable-fields="searchableFields"
              :enable-expanding="entityIsSku && hasMultipleSkus"
              :get-sub-rows="getSkuSubRows"
              @selection="onSelection"
            />
          </div>
          <!-- END IDS -->
          <!-- CATEGORIES -->
          <div v-else-if="currentSelectionGroup === 'categoryIds'">
            <TableView
              :columns="categoriesColumns"
              :data="categories"
              entity-key="category"
              :pinned-state="{}"
              :show-search="true"
              :selected-ids="currentSelection.categoryIds"
              max-height="calc(100vh - 20rem)"
              :mode="TableMode.Simple"
              @selection="onSelection"
            />
          </div>
          <!-- END CATEGORIES -->
          <!-- BRANDS -->
          <div v-else-if="currentSelectionGroup === 'brandIds'">
            <TableView
              :columns="brandsColumns"
              :data="brands"
              entity-key="brand"
              :pinned-state="{}"
              :show-search="true"
              :selected-ids="currentSelection.brandIds"
              max-height="calc(100vh - 20rem)"
              :mode="TableMode.Simple"
              @selection="onSelection"
            />
          </div>
          <!-- END BRANDS -->
          <!-- THE CALLER'S OWN LISTS -->
          <div v-else-if="currentList">
            <!-- 4rem shorter with a warning in the footer, so the body doesn't scroll. -->
            <TableView
              :key="currentList.id"
              :columns="currentList.columns"
              :data="currentList.rows"
              :entity-key="currentList.id"
              :pinned-state="{}"
              :show-search="true"
              :searchable-fields="currentList.searchableFields ?? ['name']"
              :selected-ids="listTickedIds"
              :can-select-row="isListRowFree"
              :max-height="
                warning ? 'calc(100vh - 24rem)' : 'calc(100vh - 20rem)'
              "
              :mode="TableMode.Simple"
              @selection="onListSelection"
            />
          </div>
          <!-- END THE CALLER'S OWN LISTS -->
        </div>
        <div
          :class="
            cn(
              'max-md:bg-card shrink-0 px-4 py-3 max-md:fixed max-md:bottom-16 max-md:z-50 max-md:w-full max-md:overflow-hidden max-md:border-t max-md:border-b max-md:transition-all md:h-full md:w-50 lg:w-80',
              !showSelectedList && 'max-md:max-h-11',
              showSelectedList && 'max-md:max-h-[50vh]',
            )
          "
        >
          <Button
            size="icon"
            variant="outline"
            class="absolute top-1.5 right-3 md:hidden"
            @click="showSelectedList = !showSelectedList"
          >
            <LucideChevronUp
              :class="cn('size-4', { 'rotate-180': showSelectedList })"
            />
          </Button>
          <ContentHeading>
            {{ $t('selected') }} ({{ selectedEntities.length }})
          </ContentHeading>
          <!-- IDS -->
          <ul
            v-if="currentSelectionGroup === 'ids'"
            class="overflow-auto md:h-[calc(100%-26px)]"
          >
            <li
              v-for="entity in selectedEntities"
              :key="entity._id"
              class="flex items-center gap-2.5 py-1.5 text-xs"
            >
              <span class="font-semibold">{{ entity._id }}</span>
              <span v-if="entityIsSku && !entity.isCollapsed" class="truncate">
                {{ getProductNameByProductId(String(entity.productId)) }} ({{
                  entity.name
                }})
              </span>
              <span v-else class="truncate">{{ entity.name }}</span>
              <Button
                size="icon"
                variant="outline"
                class="hover:text-negative mr-1 ml-auto shrink-0 sm:size-6"
                @click="removeSelected('ids', entity._id)"
              >
                <LucideX class="size-3" />
              </Button>
            </li>
          </ul>
          <!-- END IDS -->
          <!-- CATEGORIES -->
          <ul
            v-else-if="currentSelectionGroup === 'categoryIds'"
            class="overflow-auto md:h-[calc(100%-26px)]"
          >
            <li
              v-for="entity in selectedEntities"
              :key="entity._id"
              class="flex items-center gap-2.5 py-1.5 text-xs"
            >
              <span class="font-semibold">{{ entity._id }}</span>
              <span class="truncate">{{ entity.name }}</span>
              <Button
                size="icon"
                variant="outline"
                class="hover:text-negative mr-1 ml-auto shrink-0 sm:size-6"
                @click="removeSelected('categoryIds', entity._id)"
              >
                <LucideX class="size-3" />
              </Button>
            </li>
          </ul>
          <!-- END CATEGORIES -->
          <!-- BRANDS -->
          <ul
            v-else-if="currentSelectionGroup === 'brandIds'"
            class="overflow-auto md:h-[calc(100%-26px)]"
          >
            <li
              v-for="entity in selectedEntities"
              :key="entity._id"
              class="flex items-center gap-2.5 py-1.5 text-xs"
            >
              <span class="font-semibold">{{ entity._id }}</span>
              <span class="truncate">{{ entity.name }}</span>
              <Button
                size="icon"
                variant="outline"
                class="hover:text-negative mr-1 ml-auto shrink-0 sm:size-6"
                @click="removeSelected('brandIds', entity._id)"
              >
                <LucideX class="size-3" />
              </Button>
            </li>
          </ul>
          <!-- END BRANDS -->
          <!-- THE CALLER'S OWN LISTS -->
          <ul
            v-else-if="currentList"
            class="overflow-auto md:h-[calc(100%-26px)]"
          >
            <li
              v-for="entity in selectedEntities"
              :key="entity._id"
              class="flex items-center gap-2.5 py-1.5 text-xs"
            >
              <span class="truncate">{{ entity.name }}</span>
              <Button
                v-if="isListRowFree(entity)"
                size="icon"
                variant="outline"
                class="hover:text-negative mr-1 ml-auto shrink-0 sm:size-6"
                @click="removeFromList(entity._id)"
              >
                <LucideX class="size-3" />
              </Button>
            </li>
          </ul>
          <!-- END THE CALLER'S OWN LISTS -->
        </div>
      </SheetBody>
      <SheetFooter :class="warning && 'flex-wrap'">
        <Feedback
          v-if="warning"
          type="warning"
          class="w-full"
          data-test="selector-save-warning"
        >
          <template #description>{{ warning }}</template>
        </Feedback>
        <SheetClose as-child>
          <Button variant="outline" @click="handleCancel">
            {{ $t('cancel') }}
          </Button>
        </SheetClose>
        <SheetClose as-child>
          <Button @click="handleSave">
            {{ $t('add_selected') }}
          </Button>
        </SheetClose>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
