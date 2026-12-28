<script setup lang="ts">
import type {
  BulkAction,
  BulkRunResult,
  ColumnOptions,
  CustomerCompanyList,
  CustomerCompanyListFilters,
  ListFilterDefinition,
  ListFilterOption,
  SalesDistrict,
  StringKeyOf,
} from '#shared/types';
import {
  SELLS_FOR_US,
  companyListFilterQuery,
  companyListFiltersFromQuery,
  reachingSalesFilterValues,
  sellsForUsValue,
} from '#shared/utils/company-sales';
import { ENTITIES, entityNewUrl, entityEditUrl } from '#shared/utils/entities';
import { matchesListFilters } from '#shared/utils/list-filter';
import {
  NO_DISTRICT,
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
      linkedSalesOrganization: salesOrganizationLabel(
        company.salesOrganizationId,
      ),
    };
  });
};

const salesFilters = useCompanySalesFilters();

// FETCH DATA FOR ENTITY
// Districts load alongside: names for the column, options for the filter and
// the bulk action. So do the sales organisations' names, in the read their
// filter uses. A failed load leaves the list working without names.
const [
  { data, error, refresh },
  { data: districtsData, error: districtsError },
  { data: salesOrganizationsData, error: salesOrganizationsError },
] = await Promise.all([
  useAsyncData<Entity[]>('customer-companies-list', () =>
    customerApi.company.list({
      fields: ['salesreps', 'buyers', 'pricelists'],
    }),
  ),
  useAsyncData<SalesDistrict[]>('customer-companies-districts', () =>
    customerApi.salesDistrict.list(),
  ),
  useAsyncData<ListFilterOption[]>(
    'customer-companies-sales-organisations',
    () => salesFilters.loadSalesOrganizationOptions(),
  ),
]);
watch(
  districtsError,
  (value) => {
    if (value) geinsLogError('fetching districts failed', value);
  },
  { immediate: true },
);
watch(
  salesOrganizationsError,
  (value) => {
    if (value) geinsLogError('fetching sales organisations failed', value);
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

const salesOrganizationNames = computed(
  () =>
    new Map(
      (salesOrganizationsData.value ?? []).map(({ value, label }) => [
        value,
        label,
      ]),
    ),
);
function salesOrganizationLabel(organizationId?: string): string {
  if (!organizationId) return '–';
  return salesOrganizationNames.value.get(organizationId) ?? organizationId;
}

const { getColumns, addActionsColumn, setColumnOrder } =
  useColumns<EntityList>();

onMounted(() => {
  watch(
    [data, error, districtNames, salesOrganizationNames],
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
      linkedSalesOrganization: t('customers.linked_sales_organisation'),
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
      'linkedSalesOrganization',
      'buyers',
      'priceLists',
    ],
  };
  // GET AND SET COLUMNS

  columns.value = getColumns(dataList.value, columnOptions);
  // Both come after the column they follow, so removing them first doesn't
  // shift its index.
  const indexAfter = (key: StringKeyOf<EntityList>) =>
    columns.value.findIndex((column) => column.id === key) + 1;
  columns.value = setColumnOrder(
    columns.value,
    'salesDistrict',
    indexAfter('name'),
  );
  columns.value = setColumnOrder(
    columns.value,
    'linkedSalesOrganization',
    indexAfter('salesReps'),
  );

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

// FILTERS — client-side over the loaded list. The URL holds them, so a link
// (`?district=`, `?salesRep=`, …) opens the list filtered.
const filters = ref<CustomerCompanyListFilters>(
  companyListFiltersFromQuery(route.query),
);
// The API answers the companies of one rep or organisation at a time, so these
// filters are single.
const SALES_FILTER_KINDS = ['salesRep', 'salesOrganization'] as const;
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
  {
    name: 'salesRep',
    label: 'sales_rep',
    kind: 'multiselect',
    single: true,
    icon: 'UserRound',
    options: salesFilters.loadSalesRepOptions,
  },
  {
    name: 'salesOrganization',
    label: 'sales_organisation',
    kind: 'multiselect',
    single: true,
    icon: 'Building2',
    options: salesFilters.loadSalesOrganizationOptions,
  },
  {
    name: 'sellsForUs',
    label: 'customers.sells_for_us',
    kind: 'multiselect',
    single: true,
    icon: 'Handshake',
    options: [
      { value: SELLS_FOR_US.yes, label: t('customers.sells_for_us_yes') },
      { value: SELLS_FOR_US.no, label: t('no') },
    ],
  },
]);
const listFilters = useListFilters<CustomerCompanyListFilters>({
  definitions: filterDefinitions,
  filters,
  defaultPinned: ['district', 'salesRep'],
});
const filterSheetOpen = ref(false);
const filteredList = computed(() =>
  dataList.value.filter((company) =>
    matchesListFilters(company, filterDefinitions.value, filters.value, {
      district: (row) => row.salesDistrictId || NO_DISTRICT,
      salesRep: (row) =>
        reachingSalesFilterValues(row._id, filters.value.salesRep, (id) =>
          salesFilters.accountIds('salesRep', id),
        ),
      salesOrganization: (row) =>
        reachingSalesFilterValues(
          row._id,
          filters.value.salesOrganization,
          (id) => salesFilters.accountIds('salesOrganization', id),
        ),
      sellsForUs: sellsForUsValue,
    }),
  ),
);

// A picked rep or organisation whose companies are still loading.
const salesFilterPending = computed(() =>
  SALES_FILTER_KINDS.some((kind) =>
    (filters.value[kind] ?? []).some(
      (id) => !salesFilters.accountIds(kind, id),
    ),
  ),
);
function loadSalesFilters() {
  for (const kind of SALES_FILTER_KINDS) {
    for (const id of filters.value[kind] ?? []) {
      void salesFilters.load(kind, id).then((loaded) => {
        // Unloaded (an unknown id from the URL, or a failed call), the filter
        // would match nothing and keep the list loading.
        if (!loaded && filters.value[kind]?.includes(id))
          listFilters.clear(kind);
      });
    }
  }
}
// Immediate, so picks from the URL load their companies.
watch(
  [
    () => filters.value.district,
    () => filters.value.salesRep,
    () => filters.value.salesOrganization,
    () => filters.value.sellsForUs,
  ],
  () => {
    // Rows hidden by a filter would otherwise stay in the selection unseen.
    selectedIds.value = [];
    loadSalesFilters();
  },
  { immediate: true },
);

// Immediate, so values the list drops (an invalid `?sellsForUs=`) leave the URL.
watch(
  filters,
  (value) => {
    // A late filter load can clear a filter while the next page loads; a
    // path-less replace would then land on that page.
    if (router.currentRoute.value.path !== route.path) return;
    const query = companyListFilterQuery(route.query, value);
    if (query) router.replace({ query });
  },
  { immediate: true },
);
// Back/forward and links into the open list.
watch(
  () => route.query,
  (query) => {
    if (!companyListFilterQuery(query, filters.value)) return;
    filters.value = companyListFiltersFromQuery(query);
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
  // Placements change which companies reps reach through their districts.
  salesFilters.reset();
  loadSalesFilters();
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
      :loading="loading || salesFilterPending"
      :entity-key="entityKey"
      :columns="columns"
      :columns-version="3"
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
