<script setup lang="ts">
import type { SalesGrant } from '#shared/types';
import { TableMode } from '#shared/types';
import { formatSalesSource } from '#shared/utils/sales-district';
import { applyPickedIds } from '#shared/utils/table-selection';
import type { UseSalesRepGrantOptionsReturnType } from '@/composables/customers/useSalesRepGrantOptions';
import type { SalesRepDistrictRow } from '@/utils/sales-rep';
import type { ColumnDef } from '@tanstack/vue-table';
import { Badge, ContentTextTooltip, LucideLock } from '#components';

/**
 * The rep's own districts, picked in a table. The organisation's show ticked
 * and locked ("From organisation"), and so does a read-only rep grant. The
 * picked ids are the rep's draft (`v-model`), saved with the page.
 */
const props = defineProps<{
  organizationName: string;
  /** The organisation's saved districts. */
  organizationGrants?: SalesGrant[];
  /** The rep's saved districts: their read-only flags. */
  savedGrants?: SalesGrant[];
  /** The page's district list, shared by every rep. */
  grantOptions: UseSalesRepGrantOptionsReturnType;
}>();

const districtIds = defineModel<string[]>({ required: true });

const { t } = useI18n();
const { getColumns, getBasicCellStyle, getBasicHeaderStyle } =
  useColumns<SalesRepDistrictRow>();
const {
  districts,
  districtsLoading: loading,
  districtsError: error,
  loadDistricts,
  ensureLoaded,
} = props.grantOptions;
ensureLoaded();

const districtRows = (draftIds: string[]) =>
  salesRepDistrictRows(
    districts.value,
    props.organizationGrants,
    props.savedGrants,
    draftIds,
  );

// Built without the draft: a new `data` array sends TanStack back to page 1,
// so a tick mustn't make one. `selectedIds` draws the ticks.
const rows = computed(() => districtRows([]));
const selectedIds = computed(() =>
  districtRows(districtIds.value)
    .filter((row) => row.checked)
    .map((row) => row._id),
);
// Every district on one page, as before, so select all reaches them all.
const pageSize = computed(() => Math.max(rows.value.length, 30));

const description = computed(() =>
  props.organizationGrants?.length
    ? t('sales_organisations.rep_districts_description_organisation', {
        name: props.organizationName,
      })
    : t('sales_organisations.rep_districts_description'),
);

const canPick = (row: SalesRepDistrictRow) =>
  !row.fromOrganization && !row.locked;

// The table reports every ticked row, locked ones too.
const onSelection = (selected: SalesRepDistrictRow[]) => {
  districtIds.value = applyPickedIds(
    districtIds.value,
    rows.value.filter(canPick).map((row) => row._id),
    selected.map((row) => row._id),
  );
};

const maintainedIn = (source: string) =>
  t('districts.read_only_tooltip', { source: formatSalesSource(source) });

const columns = computed<ColumnDef<SalesRepDistrictRow>[]>(() => {
  // Built from a fixed row, so the columns don't wait for the districts.
  const cols = getColumns(
    [
      {
        _id: '',
        name: '',
        accountCount: 0,
        fromOrganization: false,
        checked: false,
        locked: false,
        source: '',
      },
    ],
    {
      selectable: true,
      sortable: false,
      includeColumns: ['name', 'accountCount'],
      columnTitles: { name: t('district'), accountCount: t('company', 2) },
      columnSizes: { accountCount: 120 },
    },
  );

  const nameCol = cols.find((col) => col.id === 'name');
  if (nameCol) {
    nameCol.cell = ({ table, row }) =>
      h('div', { class: cn(getBasicCellStyle(table), 'gap-2') }, [
        h('span', { class: 'truncate' }, row.original.name),
        row.original.fromOrganization
          ? h(
              Badge,
              { variant: 'secondary', size: 'sm', class: 'shrink-0' },
              () => t('sales_organisations.district_from_organisation'),
            )
          : null,
        row.original.locked
          ? h(
              ContentTextTooltip,
              { triggerClass: 'flex' },
              {
                default: () =>
                  h(LucideLock, {
                    class: 'text-muted-foreground size-3.5 shrink-0',
                    'aria-label': maintainedIn(row.original.source),
                  }),
                tooltip: () => maintainedIn(row.original.source),
              },
            )
          : null,
      ]);
  }

  const countCol = cols.find((col) => col.id === 'accountCount');
  if (countCol) {
    countCol.header = ({ table }) =>
      h(
        'div',
        { class: cn(getBasicHeaderStyle(table), 'justify-end px-3 sm:px-3') },
        t('company', 2),
      );
    countCol.cell = ({ table, row }) =>
      h(
        'div',
        { class: cn(getBasicCellStyle(table), 'justify-end tabular-nums') },
        String(row.original.accountCount),
      );
  }
  return cols;
});
</script>

<template>
  <ContentEditCard :title="$t('district', 2)" :description="description">
    <p
      v-if="!loading && !error && !rows.length"
      class="text-muted-foreground text-sm"
    >
      {{ $t('sales_organisations.rep_no_districts') }}
    </p>
    <TableView
      v-else
      entity-key="district"
      :mode="TableMode.Simple"
      :columns="columns"
      :data="rows"
      :page-size="pageSize"
      :loading="loading"
      :error="error"
      :on-retry="loadDistricts"
      :selected-ids="selectedIds"
      :can-select-row="canPick"
      @selection="onSelection"
    />
  </ContentEditCard>
</template>
