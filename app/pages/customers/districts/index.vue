<script setup lang="ts">
import type {
  ColumnOptions,
  SalesDistrictSummary,
  StringKeyOf,
} from '#shared/types';
import { ENTITIES } from '#shared/utils/entities';
import { formatSalesSource } from '#shared/utils/sales-district';
import type { ColumnDef, VisibilityState } from '@tanstack/vue-table';
import { ContentTextTooltip, LucideLock } from '#components';

type Entity = SalesDistrictSummary;

const { t } = useI18n();

definePageMeta({
  pageType: 'list',
});

// GLOBAL SETUP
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

const dataList = ref<Entity[]>([]);
const loading = ref(true);
const fetchError = ref(false);
const columns = ref<ColumnDef<Entity>[]>([]);
const visibilityState = ref<VisibilityState>({});

const panelOpen = ref(false);
const panelDistrict = ref<Entity>();

function openPanel(district?: Entity) {
  panelDistrict.value = district;
  panelOpen.value = true;
}

// FETCH DATA FOR ENTITY
const { data, error, refresh } = await useAsyncData<Entity[]>(
  'customer-districts-list',
  () => fetchDistricts(),
);

// Fixed key order: `getColumns` lays columns out in the first row's key order.
const mapToListData = (districts: Entity[]): Entity[] =>
  districts.map((district) => ({
    _id: district._id,
    _type: district._type,
    name: district.name,
    accountCount: district.accountCount,
    externalId: district.externalId,
    source: district.source,
    readOnly: district.readOnly,
  }));

const { getColumns, addActionsColumn, getBasicCellStyle } =
  useColumns<Entity>();

const buildColumns = (rows: Entity[]): ColumnDef<Entity>[] => {
  const columnOptions: ColumnOptions<Entity> = {
    includeColumns: ['name', 'accountCount', 'externalId'],
    columnTypes: { accountCount: 'number' },
    columnTitles: {
      accountCount: t('company', 2),
      externalId: t('customers.external_id'),
    },
  };
  const cols = getColumns(rows, columnOptions);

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
      onEdit: (item: Entity) => openPanel(item),
      onDelete: (item: Entity) => requestDelete(item),
      // Off while another delete is being checked, so it can't be raced.
      disabledActions: (item: Entity) =>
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
      dataList.value = mapToListData(newData ?? []);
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
const { getVisibilityState } = useTable<Entity>();
const hiddenColumns: StringKeyOf<Entity>[] = ['externalId'];
visibilityState.value = getVisibilityState(hiddenColumns);

async function handleDeleteConfirm() {
  if (await confirmDelete()) refresh();
}

// SET UP SEARCHABLE FIELDS
const searchableFields: Array<keyof Entity> = ['name', 'externalId'];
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
