<script setup lang="ts">
import type { SalesGrant } from '#shared/types';
import { TableMode } from '#shared/types';
import { formatSalesSource } from '#shared/utils/sales-district';
import { applyPickedIds } from '#shared/utils/table-selection';
import type { UseSalesRepGrantOptionsReturnType } from '@/composables/customers/useSalesRepGrantOptions';
import type { SalesRepDistrictRow } from '@/utils/sales-rep';
import type { ColumnDef } from '@tanstack/vue-table';

/**
 * The rep's own districts, picked in a table that says who holds each. The
 * organisation's show ticked and locked, and so does a read-only rep grant.
 * The picked ids are the rep's draft (`v-model`), saved with the page.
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

type DistrictRow = Omit<SalesRepDistrictRow, 'grantedTo'> & {
  grantedTo: string;
};

const { t } = useI18n();
const { getColumns } = useColumns<DistrictRow>();
const {
  districts,
  districtsLoading: loading,
  districtsError: error,
  loadDistricts,
  ensureLoaded,
} = props.grantOptions;
ensureLoaded();

const rows = computed<DistrictRow[]>(() =>
  salesRepDistrictRows(
    districts.value,
    props.organizationGrants,
    props.savedGrants,
    districtIds.value,
  ).map((row) => ({
    ...row,
    grantedTo: salesGrantedToLabel(row.grantedTo, t),
  })),
);
const selectedIds = computed(() =>
  rows.value.filter((row) => row.checked).map((row) => row._id),
);
// Every district on one page: select all reaches them all, and the new rows a
// tick makes can't send TanStack back to page 1.
const pageSize = computed(() => Math.max(rows.value.length, 30));

const description = computed(() =>
  props.organizationGrants?.length
    ? t('sales_organisations.rep_districts_description_organisation', {
        name: props.organizationName,
      })
    : t('sales_organisations.rep_districts_description'),
);

const canPick = (row: DistrictRow) => !row.fromOrganization && !row.locked;

// The table reports every ticked row, locked ones too.
const onSelection = (selected: DistrictRow[]) => {
  districtIds.value = applyPickedIds(
    districtIds.value,
    rows.value.filter(canPick).map((row) => row._id),
    selected.map((row) => row._id),
  );
};

const maintainedIn = (source: string) =>
  t('districts.read_only_tooltip', { source: formatSalesSource(source) });

const columns = computed<ColumnDef<DistrictRow>[]>(() =>
  // Built from a fixed row, so the columns don't wait for the districts.
  getColumns(
    [
      {
        _id: '',
        name: '',
        accountCount: 0,
        grantedTo: '',
        fromOrganization: false,
        checked: false,
        locked: false,
        source: '',
      },
    ],
    {
      selectable: true,
      sortable: false,
      includeColumns: ['name', 'accountCount', 'grantedTo'],
      columnTitles: {
        name: t('district'),
        accountCount: t('company', 2),
        grantedTo: t('sales_organisations.granted_to'),
      },
      columnSizes: { accountCount: 120, grantedTo: 180 },
      columnLocks: {
        name: (row) => (row.locked ? maintainedIn(row.source) : undefined),
      },
    },
  ),
);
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
