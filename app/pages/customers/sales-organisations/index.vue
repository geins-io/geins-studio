<script setup lang="ts">
import type {
  ColumnOptions,
  CustomerCompany,
  ListFilterDefinition,
  SalesOrganizationDeleteCheck,
  SalesOrganizationList,
  SalesOrganizationListFilters,
  SalesOrganizationSummary,
  StringKeyOf,
} from '#shared/types';
import { ENTITIES, entityEditUrl, entityNewUrl } from '#shared/utils/entities';
import { matchesListFilters } from '#shared/utils/list-filter';
import { useToast } from '@/components/ui/toast/use-toast';
import type { ColumnDef, VisibilityState } from '@tanstack/vue-table';

type Entity = SalesOrganizationSummary;
type EntityList = SalesOrganizationList;

const scope = 'pages/customers/sales-organisations/index.vue';
const { t } = useI18n();
const { toast } = useToast();
const { geinsLogError } = useGeinsLog(scope);

definePageMeta({
  pageType: 'list',
});

// GLOBAL SETUP
const { customerApi } = useGeinsRepository();
const dataList = ref<EntityList[]>([]);
const entityKey = ENTITIES.sales_organisation.key;
const newEntityUrl = entityNewUrl(entityKey);
const loading = ref(true);
const columns = ref<ColumnDef<EntityList>[]>([]);
const visibilityState = ref<VisibilityState>({});
const fetchError = ref(false);

// FETCH DATA
// Only the query answers the rep/district/company counts. A merchant has few
// organisations, so one page of the maximum size holds them all and the table
// sorts, pages and filters them in the browser.
const { data, error, refresh } = await useAsyncData<Entity[]>(
  'customer-sales-organisations-list',
  async () => {
    const result = await customerApi.salesOrganization.query({
      pageSize: 1000,
    });
    return Array.isArray(result?.items) ? result.items : [];
  },
);

// The linked company's name. Lazy, so a large company list doesn't hold up the
// rows; until it lands (or if it fails) the column shows a dash.
const { data: companies } = useLazyAsyncData<CustomerCompany[]>(
  'customer-sales-organisations-companies',
  async () => {
    try {
      const result = await customerApi.company.list();
      return Array.isArray(result) ? result : [];
    } catch (err) {
      geinsLogError('failed to fetch companies:', err);
      return [];
    }
  },
);

const companyNames = computed(
  () =>
    new Map(
      (companies.value ?? []).map((company) => [company._id, company.name]),
    ),
);

const mapToListData = (list: Entity[]): EntityList[] =>
  list.map(({ accountId, ...rest }) => ({
    ...rest,
    linkedCompany: (accountId && companyNames.value.get(accountId)) || '–',
  }));

// FILTERS (client mode: the rows are all here)
const filters = ref<SalesOrganizationListFilters>({});
const filterDefinitions: ListFilterDefinition<SalesOrganizationListFilters>[] =
  [
    {
      name: 'types',
      label: 'type',
      kind: 'multiselect',
      options: (['internal', 'external'] as const).map((type) => ({
        value: type,
        label: t(`sales_organisations.type_${type}`),
      })),
    },
    {
      name: 'status',
      label: 'status',
      kind: 'multiselect',
      options: [
        { value: 'active', label: t('active') },
        { value: 'inactive', label: t('inactive') },
      ],
    },
    {
      name: 'tags',
      label: 'tag',
      kind: 'multiselect',
      options: async () => {
        const tags = await customerApi.salesOrganization.tags();
        return (Array.isArray(tags) ? tags : []).map((tag) => ({
          value: tag,
          label: tag,
        }));
      },
    },
  ];
const listFilters = useListFilters<SalesOrganizationListFilters>({
  definitions: filterDefinitions,
  filters,
  defaultPinned: ['types'],
});
const filterSheetOpen = ref(false);

const filteredList = computed(() =>
  dataList.value.filter((row) =>
    matchesListFilters(row, filterDefinitions, filters.value, {
      types: (item) => item.type,
      status: (item) => (item.active ? 'active' : 'inactive'),
    }),
  ),
);

// COLUMNS
const {
  getColumns,
  addActionsColumn,
  orderAndFilterColumns,
  getBasicCellStyle,
} = useColumns<EntityList>();
const SalesOrganizationTypeBadge = resolveComponent(
  'SalesOrganizationTypeBadge',
);

const buildColumns = (rows: EntityList[]): ColumnDef<EntityList>[] => {
  const columnOptions: ColumnOptions<EntityList> = {
    columnTypes: {
      name: 'link',
      active: 'status',
      createdAt: 'date',
    },
    linkColumns: {
      name: { entityKey, idField: '_id' },
    },
    columnTitles: {
      name: t('name'),
      type: t('type'),
      tags: t('tag', 2),
      active: t('status'),
      salesRepCount: t('sales_rep', 2),
      districtCount: t('district', 2),
      accountCount: t('company', 2),
      linkedCompany: t('sales_organisations.linked_company'),
      createdAt: t('created'),
    },
    excludeColumns: [
      'isDefault',
      'modifiedAt',
      'salesRepVisibility',
      'reachedAccountCount',
    ],
  };

  const cols = orderAndFilterColumns(getColumns(rows, columnOptions), [
    '_id',
    'name',
    'type',
    'tags',
    'active',
    'salesRepCount',
    'districtCount',
    'accountCount',
    'linkedCompany',
    'createdAt',
  ]);

  const typeCol = cols.find((col) => col.id === 'type');
  if (typeCol) {
    typeCol.cell = ({ table, row }) =>
      h(
        'div',
        { class: getBasicCellStyle(table) },
        h(SalesOrganizationTypeBadge, { type: row.original.type }),
      );
  }

  addActionsColumn(
    cols,
    {
      onEdit: (item: EntityList) =>
        navigateTo(entityEditUrl(entityKey, String(item._id))),
      onDelete: (item: EntityList) => openDeleteDialog(item),
    },
    'actions',
    ['edit', 'delete'],
  );

  return cols;
};

onMounted(() => {
  watch(
    [data, error, companyNames],
    ([newData, newError]) => {
      if (newError) {
        fetchError.value = true;
        dataList.value = [];
        return;
      }
      fetchError.value = false;
      if (newData) {
        dataList.value = mapToListData(newData);
      }
      // `getColumns` needs a row to read keys from, so a list that loaded
      // empty or failed gets its columns once the first rows arrive.
      if (dataList.value.length && !columns.value.length) {
        columns.value = buildColumns(dataList.value);
      }
    },
    { immediate: true },
  );

  loading.value = false;
});

const { getVisibilityState } = useTable<EntityList>();
const hiddenColumns: StringKeyOf<EntityList>[] = ['_id'];
visibilityState.value = getVisibilityState(hiddenColumns);

// DELETE + DEACTIVATE
const target = ref<EntityList>();
const deleteCheck = ref<SalesOrganizationDeleteCheck>({
  blocked: false,
  canDeactivate: false,
  lastInternal: false,
});
const deleteDialogOpen = ref(false);
const deactivateDialogOpen = ref(false);
const deleting = ref(false);
const deactivating = ref(false);

const openDeleteDialog = async (item: EntityList) => {
  await nextTick();
  target.value = item;
  deleteCheck.value = salesOrganizationDeleteCheck(item, {
    salesRepCount: item.salesRepCount,
    internalCount: dataList.value.filter((row) => row.type === 'internal')
      .length,
  });
  deleteDialogOpen.value = true;
};

const openDeactivateDialog = () => {
  deleteDialogOpen.value = false;
  deactivateDialogOpen.value = true;
};

// Failures reach the user through the global API error toast.
const confirmDelete = async () => {
  if (!target.value) return;
  deleting.value = true;
  try {
    await customerApi.salesOrganization.delete(target.value._id);
    toast({ title: t('entity_deleted', { entityKey }), variant: 'positive' });
    deleteDialogOpen.value = false;
    await refresh();
  } catch (err) {
    geinsLogError('failed to delete sales organisation:', err);
  } finally {
    deleting.value = false;
  }
};

const confirmDeactivate = async () => {
  if (!target.value) return;
  deactivating.value = true;
  try {
    await customerApi.salesOrganization.update(target.value._id, {
      active: false,
    });
    toast({
      title: t('entity_deactivated', { entityKey }),
      variant: 'positive',
    });
    deactivateDialogOpen.value = false;
    await refresh();
  } catch (err) {
    geinsLogError('failed to deactivate sales organisation:', err);
  } finally {
    deactivating.value = false;
  }
};

const searchableFields: Array<keyof EntityList> = ['name'];
</script>

<template>
  <SalesOrganizationDialogDelete
    v-model:open="deleteDialogOpen"
    :name="target?.name ?? ''"
    :check="deleteCheck"
    :sales-rep-count="target?.salesRepCount ?? 0"
    :loading="deleting"
    @confirm="confirmDelete"
    @deactivate="openDeactivateDialog"
  />
  <SalesOrganizationDialogDeactivate
    v-model:open="deactivateDialogOpen"
    :name="target?.name ?? ''"
    :is-default="!!target?.isDefault"
    :loading="deactivating"
    @confirm="confirmDeactivate"
  />
  <ContentHeader
    :title="$t(entityKey, 2)"
    :description="$t('sales_organisations.list_description')"
  >
    <ContentActionBar>
      <ButtonIcon icon="new" :href="newEntityUrl">
        {{ $t('new_entity', { entityKey }) }}
      </ButtonIcon>
    </ContentActionBar>
  </ContentHeader>
  <NuxtErrorBoundary>
    <TableView
      :loading="loading"
      :entity-key="entityKey"
      :columns="columns"
      :data="filteredList"
      :init-visibility-state="visibilityState"
      :searchable-fields="searchableFields"
      :filtered="listFilters.totalActive.value > 0"
      :error="fetchError"
      :on-retry="refresh"
      @clear-filters="listFilters.clearAll"
    >
      <template #toolbar>
        <ListFilterBar
          :list-filters="listFilters"
          @open-all="filterSheetOpen = true"
        />
      </template>
      <template #empty-actions>
        <ButtonIcon
          icon="new"
          variant="secondary"
          @click="navigateTo(newEntityUrl)"
        >
          {{ $t('create_new_entity', { entityKey }) }}
        </ButtonIcon>
      </template>
    </TableView>
  </NuxtErrorBoundary>
  <ListFilterSheet v-model:open="filterSheetOpen" :list-filters="listFilters" />
</template>
