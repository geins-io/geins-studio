<script setup lang="ts">
import type {
  ColumnOptions,
  CustomerCompanySummary,
  SalesDistrictList,
  SalesDistrictSummary,
  SalesRep,
  StringKeyOf,
} from '#shared/types';
import { salesRepLabel } from '#shared/utils/company-sales';
import { ENTITIES } from '#shared/utils/entities';
import { formatSalesSource } from '#shared/utils/sales-district';
import {
  companiesByDistrict,
  salesRepsByDistrict,
} from '#shared/utils/sales-list';
import type { ColumnDef, VisibilityState } from '@tanstack/vue-table';
import { ContentTextTooltip, LucideLock } from '#components';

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

const panelOpen = ref(false);
const panelDistrict = ref<Entity>();

function openPanel(district?: Entity) {
  panelDistrict.value = district;
  panelOpen.value = true;
}

// FETCH DATA FOR ENTITY
/** The rows, and the reads that name their counts: `undefined` when one failed. */
interface ListData {
  items: Entity[];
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

// Every company and rep once, grouped per district in the browser, in the
// same go as the districts so the names agree with `accountCount`.
const { data, error, refresh } = await useAsyncData<ListData>(
  'customer-districts-list',
  async () => {
    const [items, reps, companies] = await Promise.all([
      fetchDistricts(),
      settle('sales reps', customerApi.salesRep.queryAll()),
      settle('companies', customerApi.company.queryAll()),
    ]);
    return { items, reps, companies };
  },
);

// Fixed key order: `getColumns` lays columns out in the first row's key order.
const mapToListData = ({ items, reps, companies }: ListData): EntityList[] => {
  const repsByDistrict = reps && salesRepsByDistrict(reps);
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
    // No count of its own to fall back on: a dash when the reps didn't load.
    salesReps: createTooltip({
      items: repsByDistrict && (repsByDistrict.get(district._id) ?? []),
      entityKey: 'sales_rep',
      formatter: salesRepLabel,
      emptyMessage: repsByDistrict ? undefined : '–',
      t,
    }),
    accountCount: district.accountCount,
    externalId: district.externalId,
    source: district.source,
    readOnly: district.readOnly,
  }));
};

const { getColumns, addActionsColumn, getBasicCellStyle } =
  useColumns<EntityList>();

const buildColumns = (rows: EntityList[]): ColumnDef<EntityList>[] => {
  const columnOptions: ColumnOptions<EntityList> = {
    includeColumns: ['name', 'companies', 'salesReps', 'externalId'],
    columnTypes: { companies: 'tooltip', salesReps: 'tooltip' },
    sortableColumns: { salesReps: false },
    columnTitles: {
      companies: t('company', 2),
      salesReps: t('sales_rep', 2),
      externalId: t('customers.external_id'),
    },
  };
  const cols = getColumns(rows, columnOptions);

  // A hover list sorts by the API's count.
  const companiesCol = cols.find((col) => col.id === 'companies');
  if (companiesCol) {
    companiesCol.sortingFn = (a, b) =>
      a.original.accountCount - b.original.accountCount;
  }

  // The name opens the edit panel (districts have no page of their own); a
  // lock marks the ones the source system maintains.
  const nameCol = cols.find((col) => col.id === 'name');
  if (nameCol) {
    nameCol.cell = ({ table, row }) =>
      h('div', { class: cn(getBasicCellStyle(table), 'gap-2') }, [
        h(
          'button',
          {
            type: 'button',
            class: 'link-text truncate text-left',
            onClick: () => openPanel(row.original),
          },
          row.original.name,
        ),
        row.original.readOnly
          ? h(
              ContentTextTooltip,
              { triggerClass: 'flex' },
              {
                default: () =>
                  h(LucideLock, {
                    class: 'text-muted-foreground size-3.5',
                    'aria-label': t('districts.read_only_title'),
                  }),
                tooltip: () =>
                  t('districts.read_only_tooltip', {
                    source: formatSalesSource(row.original.source),
                  }),
              },
            )
          : null,
      ]);
  }

  addActionsColumn(
    cols,
    {
      onEdit: (item: EntityList) => openPanel(item),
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
      // `getColumns` needs a row to read keys from, so a list that started
      // empty gets its columns once the first district is added.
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
const hiddenColumns: StringKeyOf<EntityList>[] = ['externalId'];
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
  <DistrictPanel
    v-model:open="panelOpen"
    :district="panelDistrict"
    @saved="refresh()"
    @deleted="refresh()"
  />
  <ContentHeader
    :title="$t(entityKey, 2)"
    :description="$t('districts.list_description')"
  >
    <ContentActionBar>
      <ButtonIcon icon="new" @click="openPanel()">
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
      :columns-version="2"
      :init-visibility-state="visibilityState"
      :searchable-fields="searchableFields"
      :error="fetchError"
      :on-retry="refresh"
    >
      <template #empty-actions>
        <ButtonIcon icon="new" variant="secondary" @click="openPanel()">
          {{ $t('create_new_entity', { entityKey }) }}
        </ButtonIcon>
      </template>
    </TableView>
  </NuxtErrorBoundary>
</template>
