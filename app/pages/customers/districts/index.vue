<script setup lang="ts">
import type {
  ColumnOptions,
  CustomerCompanySummary,
  SalesDistrictList,
  SalesDistrictSummary,
  SalesOrganization,
  SalesRep,
  StringKeyOf,
} from '#shared/types';
import { ENTITIES, entityEditUrl, entityNewUrl } from '#shared/utils/entities';
import { formatSalesSource, toItems } from '#shared/utils/sales-district';
import {
  companiesByDistrict,
  holderNamesByDistrict,
} from '#shared/utils/sales-list';
import type { ColumnDef, VisibilityState } from '@tanstack/vue-table';

type Entity = SalesDistrictSummary;
type EntityList = SalesDistrictList;

const scope = 'pages/customers/districts/index.vue';
const { t } = useI18n();
const { geinsLogError } = useGeinsLog(scope);

definePageMeta({
  pageType: 'list',
});

// GLOBAL SETUP
const { customerApi } = useGeinsRepository();
const entityKey = ENTITIES.district.key;
const newEntityUrl = entityNewUrl(entityKey);
const { fetchDistricts } = useSalesDistricts();
const {
  open: deleteOpen,
  district: deleteTarget,
  block: deleteBlock,
  holders: deleteHolders,
  checking: deleteChecking,
  deleting,
  requestDelete,
  confirmDelete,
} = useSalesDistrictDelete();

const dataList = ref<EntityList[]>([]);
const loading = ref(true);
const fetchError = ref(false);
const columns = ref<ColumnDef<EntityList>[]>([]);
const visibilityState = ref<VisibilityState>({});

// FETCH DATA FOR ENTITY
/** The rows, and the reads that name their counts: `undefined` when one failed. */
interface ListData {
  items: Entity[];
  organizations?: SalesOrganization[];
  reps?: SalesRep[];
  companies?: CustomerCompanySummary[];
}

// A failed name read leaves its cells without a hover.
function settle<T>(what: string, read: Promise<T>): Promise<T | undefined> {
  return read.catch((err) => {
    geinsLogError(`failed to fetch ${what}:`, err);
    return undefined;
  });
}

// Every company, organisation and rep once, grouped per district in the
// browser, in the same go as the districts so the names agree with
// `accountCount`.
const { data, error, refresh } = await useAsyncData<ListData>(
  'customer-districts-list',
  async () => {
    const [items, organizations, reps, companies] = await Promise.all([
      fetchDistricts(),
      // A GET: never raises the global error toast.
      settle(
        'sales organisations',
        customerApi.salesOrganization.list().then(toItems<SalesOrganization>),
      ),
      settle('sales reps', customerApi.salesRep.queryAll()),
      settle('companies', customerApi.company.queryAll()),
    ]);
    return { items, organizations, reps, companies };
  },
);

// Fixed key order: `getColumns` lays columns out in the first row's key order.
const mapToListData = ({
  items,
  organizations,
  reps,
  companies,
}: ListData): EntityList[] => {
  const holderNames =
    organizations && reps && holderNamesByDistrict(organizations, reps);
  const companiesPlaced = companies && companiesByDistrict(companies);

  return items.map((district) => ({
    _id: district._id,
    _type: district._type,
    name: district.name,
    companies: createTooltip({
      items: companiesPlaced && (companiesPlaced.get(district._id) ?? []),
      count: district.accountCount,
      entityKey: 'company',
      formatter: (company) => company.name,
      t,
    }),
    // No count of its own to fall back on: a dash when either read failed.
    heldBy: createTooltip({
      items: holderNames && (holderNames.get(district._id) ?? []),
      entityKey: 'holder',
      formatter: (name) => name,
      emptyMessage: holderNames ? undefined : '–',
      t,
    }),
    accountCount: district.accountCount,
    externalId: district.externalId,
    source: district.source,
    readOnly: district.readOnly,
  }));
};

const { getColumns, addActionsColumn } = useColumns<EntityList>();

const buildColumns = (rows: EntityList[]): ColumnDef<EntityList>[] => {
  const columnOptions: ColumnOptions<EntityList> = {
    // The name's link reads the id from its (hidden) column.
    includeColumns: ['_id', 'name', 'companies', 'heldBy', 'externalId'],
    columnTypes: { name: 'link', companies: 'tooltip', heldBy: 'tooltip' },
    linkColumns: { name: { entityKey, idField: '_id' } },
    sortableColumns: { heldBy: false },
    columnTitles: {
      companies: t('company', 2),
      heldBy: t('districts.held_by'),
      externalId: t('customers.external_id'),
    },
    columnLocks: {
      name: (row) =>
        row.readOnly
          ? t('districts.read_only_tooltip', {
              source: formatSalesSource(row.source),
            })
          : undefined,
    },
  };
  const cols = getColumns(rows, columnOptions);

  // A hover list sorts by the API's count.
  const companiesCol = cols.find((col) => col.id === 'companies');
  if (companiesCol) {
    companiesCol.sortingFn = (a, b) =>
      a.original.accountCount - b.original.accountCount;
  }

  addActionsColumn(
    cols,
    {
      onEdit: (item: EntityList) =>
        navigateTo(entityEditUrl(entityKey, item._id)),
      onDelete: (item: EntityList) => requestDelete(item),
      // Off while another delete is being checked, so it can't be raced.
      disabledActions: (item: EntityList) =>
        item.readOnly || deleteChecking.value ? ['delete'] : [],
    },
    'actions',
    ['edit', 'delete'],
  );
  return cols;
};

onMounted(() => {
  watch(
    [data, error],
    ([newData, newError]) => {
      if (newError) {
        fetchError.value = true;
        dataList.value = [];
        return;
      }
      fetchError.value = false;
      dataList.value = newData ? mapToListData(newData) : [];
      // `getColumns` needs a row to read keys from, so a list that failed first
      // gets its columns once a retry brings rows.
      if (dataList.value.length && !columns.value.length) {
        columns.value = buildColumns(dataList.value);
      }
    },
    { immediate: true },
  );
  loading.value = false;
});

// SET COLUMN VISIBILITY STATE
const { getVisibilityState } = useTable<EntityList>();
const hiddenColumns: StringKeyOf<EntityList>[] = ['_id', 'externalId'];
visibilityState.value = getVisibilityState(hiddenColumns);

async function handleDeleteConfirm() {
  if (await confirmDelete()) refresh();
}

// SET UP SEARCHABLE FIELDS
const searchableFields: Array<keyof EntityList> = ['name', 'externalId'];
</script>

<template>
  <DistrictDeleteDialog
    v-model:open="deleteOpen"
    :district="deleteTarget"
    :block="deleteBlock"
    :holders="deleteHolders"
    :loading="deleting"
    @confirm="handleDeleteConfirm"
  />
  <ContentHeader
    :title="$t(entityKey, 2)"
    :description="$t('districts.list_description')"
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
      :data="dataList"
      :columns-version="4"
      :init-visibility-state="visibilityState"
      :searchable-fields="searchableFields"
      :error="fetchError"
      :on-retry="refresh"
    >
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
