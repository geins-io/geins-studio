<script setup lang="ts">
import type {
  BulkAction,
  BulkRunResult,
  ColumnOptions,
  CustomerCompanyList,
  CustomerCompanyListFilters,
  ListFilterDefinition,
  SalesDistrict,
} from '#shared/types';
import { ENTITIES, entityNewUrl, entityEditUrl } from '#shared/utils/entities';
import { matchesListFilters } from '#shared/utils/list-filter';
import {
  NO_DISTRICT,
  districtFilterFromQuery,
  districtFilterToQuery,
  districtPlacementCall,
  toItems,
} from '#shared/utils/sales-district';
import type { ColumnDef } from '@tanstack/vue-table';
type Entity = CustomerCompany;
type EntityList = CustomerCompanyList;

const { t } = useI18n();

definePageMeta({
  pageType: 'list',
});

// GLOBAL SETUP
const { customerApi } = useGeinsRepository();
const { deleteCompany, extractCompanyGroupsFromTags } = useCustomerCompanies();
const dataList = ref<EntityList[]>([]);
const entityKey = ENTITIES.company.key;
const newEntityUrl = entityNewUrl(entityKey);
const loading = ref(true);
const columns = ref<ColumnDef<EntityList>[]>([]);

const fetchError = ref(false);
const route = useRoute();
const router = useRouter();
const { geinsLogError } = useGeinsLog('pages/customers/companies');

// Add the mapping function
const mapToListData = (companies: Entity[]): EntityList[] => {
  return companies.map((company) => {
    const groups = extractCompanyGroupsFromTags(company.tags);

    const companyGroups = createTooltip({
      items: groups,
      entityKey: 'company_group',
      formatter: (group) => `${group}`,
      t,
    });

    const buyers = createTooltip({
      items: company.buyers,
      entityKey: 'buyer',
      formatter: (buyer) => `${fullName(buyer)} (${buyer._id})`,
      t,
    });

    const salesReps = createTooltip({
      items: company.salesReps,
      entityKey: 'sales_rep',
      formatter: (salesRep) => fullName(salesRep),
      t,
    });

    const priceLists = createTooltip({
      items: company.priceLists,
      entityKey: 'price_list',
      formatter: (priceList) => `${priceList?.name}`,
      t,
    });

    return {
      ...company,
      companyGroups,
      salesReps,
      buyers,
      priceLists,
      salesDistrict: districtLabel(company.salesDistrictId),
    };
  });
};

// FETCH DATA FOR ENTITY
// Districts load alongside: names for the column, options for the filter and
// the bulk action. A failed load leaves the list working without names.
const [
  { data, error, refresh },
  { data: districtsData, error: districtsError },
] = await Promise.all([
  useAsyncData<Entity[]>('customer-companies-list', () =>
    customerApi.company.list({
      fields: ['salesreps', 'buyers', 'pricelists'],
    }),
  ),
  useAsyncData<SalesDistrict[]>('customer-companies-districts', () =>
    customerApi.salesDistrict.list(),
  ),
]);
watch(
  districtsError,
  (value) => {
    if (value) geinsLogError('fetching districts failed', value);
  },
  { immediate: true },
);

const districts = computed(() => toItems<SalesDistrict>(districtsData.value));
const districtNames = computed(
  () =>
    new Map(districts.value.map((district) => [district._id, district.name])),
);
// The id stands in when the district list didn't load.
function districtLabel(districtId?: string): string {
  if (!districtId) return '–';
  return districtNames.value.get(districtId) ?? districtId;
}

const { getColumns, addActionsColumn, setColumnOrder } =
  useColumns<EntityList>();

onMounted(() => {
  watch(
    [data, error, districtNames],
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
    },
    { immediate: true },
  );

  // SET UP COLUMN OPTIONS FOR ENTITY
  const columnOptions: ColumnOptions<EntityList> = {
    selectable: true,
    columnTypes: {
      name: 'link',
      buyers: 'tooltip',
      salesReps: 'tooltip',
      companyGroups: 'tooltip',
      priceLists: 'tooltip',
    },
    linkColumns: {
      name: { entityKey: entityKey, idField: '_id' },
    },
    columnTitles: {
      active: t('status'),
      limitedProductAccess: t('customers.product_access_restricted_label'),
      salesDistrict: t('district'),
      exVat: t('customers.vat_not_charged'),
    },
    excludeColumns: [
      'meta',
      'addresses',
      'tags',
      'creditLimit',
      'creditLimitCurrency',
      // Raw IDs: the list shows names instead
      'salesDistrictId',
      'salesOrganizationId',
    ],
    defaultColumns: [
      '_id',
      'name',
      'salesDistrict',
      'active',
      'vatNumber',
      'channels',
      'companyGroups',
      'salesReps',
      'buyers',
      'priceLists',
    ],
  };
  // GET AND SET COLUMNS

  columns.value = getColumns(dataList.value, columnOptions);
  const nameIndex = columns.value.findIndex((column) => column.id === 'name');
  columns.value = setColumnOrder(columns.value, 'salesDistrict', nameIndex + 1);

  addActionsColumn(
    columns.value,
    {
      onEdit: (item: Entity) =>
        navigateTo(entityEditUrl(entityKey, String(item._id))),
      onDelete: async (item: Entity) => await openDeleteDialog(item._id),
    },
    'actions',
    ['edit', 'delete'],
  );

  loading.value = false;
});

const deleteDialogOpen = ref(false);
const deleting = ref(false);
const deleteId = ref<string | undefined>();
const openDeleteDialog = async (id?: string) => {
  await nextTick();
  deleteId.value = id;
  deleteDialogOpen.value = true;
};
const confirmDelete = async () => {
  deleting.value = true;
  const success = await deleteCompany(deleteId.value, entityKey);
  if (success) {
    refresh();
  }
  deleting.value = false;
  deleteDialogOpen.value = false;
};
// SET UP SEARCHABLE FIELDS
const searchableFields: Array<keyof EntityList> = ['_id', 'name', 'vatNumber'];

const selectedIds = ref<string[]>([]);

// FILTERS — client-side over the loaded list; `?district=` opens it filtered.
const filters = ref<CustomerCompanyListFilters>({
  district: districtFilterFromQuery(route.query.district),
});
const filterDefinitions = computed<
  ListFilterDefinition<CustomerCompanyListFilters>[]
>(() => [
  {
    name: 'district',
    label: 'district',
    kind: 'multiselect',
    icon: 'MapPinned',
    options: [
      ...districts.value.map((district) => ({
        value: district._id,
        label: district.name,
      })),
      { value: NO_DISTRICT, label: t('no_entity', { entityKey: 'district' }) },
    ],
  },
]);
const listFilters = useListFilters<CustomerCompanyListFilters>({
  definitions: filterDefinitions,
  filters,
  defaultPinned: ['district'],
});
const filterSheetOpen = ref(false);
const filteredList = computed(() =>
  dataList.value.filter((company) =>
    matchesListFilters(company, filterDefinitions.value, filters.value, {
      district: (row) => row.salesDistrictId || NO_DISTRICT,
    }),
  ),
);

watch(
  () => filters.value.district,
  (values) => {
    // Rows hidden by a filter would otherwise stay in the selection unseen.
    selectedIds.value = [];
    const district = districtFilterToQuery(values);
    if (district === route.query.district) return;
    const { district: _, ...query } = route.query;
    router.replace({ query: district ? { ...query, district } : query });
  },
);
// Back/forward and links into the open list.
watch(
  () => route.query.district,
  (raw) => {
    const values = districtFilterFromQuery(raw);
    if (
      districtFilterToQuery(values) ===
      districtFilterToQuery(filters.value.district)
    )
      return;
    filters.value = { ...filters.value, district: values };
  },
);

// BULK ACTIONS
const bulkSheetOpen = ref(false);
const companiesById = computed(
  () => new Map(dataList.value.map((company) => [company._id, company])),
);
const CompanyBulkDistrict = resolveComponent('CompanyBulkDistrict');
const districtOptionLabel = (value?: string) =>
  value === NO_DISTRICT
    ? t('no_entity', { entityKey: 'district' })
    : districtLabel(value);

// No bulk route for placements: one call per company. A 422 is a read-only
// placement (read-only districts can't be picked), so it's skipped, not failed.
const setDistrictAction = computed<BulkAction<string | undefined>>(() => ({
  key: 'set-district',
  label: t('customers.set_district'),
  icon: 'MapPinned',
  component: CompanyBulkDistrict,
  componentProps: { districts: districts.value },
  initialValue: () => undefined,
  isValid: (value) => !!value,
  summary: (value) => ({
    path: [districtOptionLabel(value)],
    icon: 'MapPinned',
  }),
  perItem: {
    concurrency: 5,
    isSkipped: (error) => getErrorStatus(error) === 422,
    skippedMessage: (count) =>
      t('customers.bulk_district_skipped', { count }, count),
  },
  run: async ([id], value, options) => {
    if (!id || !value) return;
    const call = districtPlacementCall(
      companiesById.value.get(id)?.salesDistrictId,
      value,
    );
    if (call.kind === 'none') return;
    const account = customerApi.salesDistrict.id(call.districtId).account;
    await (call.kind === 'add'
      ? account.add(id, options)
      : account.remove(id, options));
  },
  successMessage: (count) => t('entity_updated', { entityKey }, count),
}));
const bulkActions = computed<BulkAction[]>(() => [setDistrictAction.value]);

// Failed companies stay selected so the user can retry just those.
async function onBulkDone(result: BulkRunResult) {
  selectedIds.value = result.failed;
  await refresh();
}
</script>

<template>
  <DialogDelete
    v-model:open="deleteDialogOpen"
    :entity-key="entityKey"
    :loading="deleting"
    @confirm="confirmDelete"
  />
  <ListFilterSheet v-model:open="filterSheetOpen" :list-filters="listFilters" />
  <ListBulkActionSheet
    v-model:open="bulkSheetOpen"
    :actions="bulkActions"
    :ids="selectedIds"
    :entity-key="entityKey"
    @done="onBulkDone"
  />
  <ContentHeader :title="$t(entityKey, 2)">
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
      :columns-version="2"
      :data="filteredList"
      :selected-ids="selectedIds"
      :filtered="listFilters.totalActive.value > 0"
      :searchable-fields="searchableFields"
      :error="fetchError"
      :on-retry="refresh"
      @clear-filters="listFilters.clearAll"
      @selection="(rows) => (selectedIds = rows.map((row) => row._id))"
    >
      <template #toolbar>
        <div class="flex flex-wrap items-center gap-2">
          <ListFilterBar
            :list-filters="listFilters"
            @open-all="filterSheetOpen = true"
          />
          <ListBulkBar
            v-if="selectedIds.length"
            :count="selectedIds.length"
            :total="filteredList.length"
            @clear="selectedIds = []"
          >
            <Button variant="link" size="sm" @click="bulkSheetOpen = true">
              {{ $t('choose_action') }}
            </Button>
          </ListBulkBar>
        </div>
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
</template>
