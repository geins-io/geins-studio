<script setup lang="ts">
import type {
  SalesOrganization,
  SalesRep,
  SalesRepAccount,
} from '#shared/types';
import { TableMode } from '#shared/types';
import { entityEditUrl } from '#shared/utils/entities';
import { pagedToBatchResult } from '#shared/utils/sales-district';
import type { ColumnDef } from '@tanstack/vue-table';
import { NuxtLink } from '#components';

/**
 * "Can act for": every company the rep can act for as last saved, how it's
 * reached and who holds the grant. Paged and searched on the server.
 */
const props = withDefaults(
  defineProps<{
    /** The saved rep; none for a new one. */
    saved?: SalesRep;
    /** The saved organisation: an inactive one gives its reps no companies. */
    organization?: SalesOrganization;
    /** The page has unsaved changes, which the list doesn't show yet. */
    unsavedChanges?: boolean;
  }>(),
  { saved: undefined, organization: undefined, unsavedChanges: false },
);

type ReachRow = Pick<SalesRepAccount, '_id' | 'name'> & {
  district: string;
  access: string;
  grantedTo: string;
};

const PAGE_SIZES = [10, 30, 60];

const { t } = useI18n();
const { customerApi } = useGeinsRepository();
const { getColumns, orderAndFilterColumns, getBasicCellStyle } =
  useColumns<ReachRow>();

const {
  items,
  total,
  pending,
  error,
  searchInput,
  search,
  pagination,
  refresh,
} = useListQuery<SalesRepAccount, Record<string, never>>({
  key: `sales-rep-reach-${useId()}`,
  fetcher: async ({ page, pageSize, search }) => {
    const id = props.saved?._id;
    if (!id) return pagedToBatchResult<SalesRepAccount>(undefined);
    return pagedToBatchResult(
      await customerApi.salesRep
        .id(id)
        .accounts.query({ page, pageSize, ...(search && { search }) }),
    );
  },
  defaults: { filters: {}, pageSize: PAGE_SIZES[0] },
  pageSizes: PAGE_SIZES,
});

// The title counts every company, not only the ones a search finds.
const reachCount = ref<number>();
watch(
  [total, pending],
  ([count, busy]) => {
    if (!busy && !error.value && !search.value) reachCount.value = count;
  },
  { immediate: true },
);

// A Save hands the rep and the organisation new objects; reload when what the
// list follows changed.
watch(
  () =>
    JSON.stringify([
      props.saved,
      props.organization?.active,
      props.organization?.districts,
      props.organization?.accounts,
    ]),
  () => refresh(),
);

const noDistrict = computed(() => t('no_entity', { entityKey: 'district' }));

const label = (key: string | undefined, value: string) =>
  key ? t(key) : value;

const rows = computed<ReachRow[]>(() =>
  items.value.map((account) => ({
    _id: account._id,
    name: account.name || account._id,
    district: account.salesDistrictName || noDistrict.value,
    access: label(salesOrganizationAccessKey(account.access), account.access),
    grantedTo: label(
      salesGrantedToLabelKey(account.grantedTo),
      account.grantedTo,
    ),
  })),
);

// Built from a fixed row: an empty page would leave `getColumns` no keys.
const columns = computed<ColumnDef<ReachRow>[]>(() => {
  const cols = orderAndFilterColumns(
    getColumns(
      [{ _id: '', name: '', district: '', access: '', grantedTo: '' }],
      {
        sortable: false,
        columnTitles: {
          name: t('company'),
          district: t('district'),
          access: t('sales_organisations.access'),
          grantedTo: t('sales_organisations.granted_to'),
        },
      },
    ),
    ['name', 'district', 'access', 'grantedTo'],
  );
  const nameCol = cols.find((col) => col.id === 'name');
  if (nameCol) {
    nameCol.cell = ({ table, row }) =>
      h(
        'div',
        { class: getBasicCellStyle(table) },
        h(
          NuxtLink,
          {
            to: entityEditUrl('company', row.original._id),
            class: 'link-text truncate',
          },
          { default: () => row.original.name },
        ),
      );
  }
  return cols;
});

const title = computed(() =>
  reachCount.value === undefined
    ? t('sales_organisations.reach_title')
    : t('sales_organisations.reach_title_count', { count: reachCount.value }),
);

const emptyReason = computed(() => {
  switch (
    salesRepReachEmptyReason(props.saved, props.organization?.active !== false)
  ) {
    case 'unsaved':
      return t('sales_organisations.rep_reach_empty_unsaved');
    case 'rep_inactive':
      return t('sales_organisations.rep_reach_empty_inactive');
    case 'organization_inactive':
      return t('sales_organisations.reach_inactive', {
        name: props.organization?.name ?? '',
      });
    default:
      return t('sales_organisations.rep_reach_empty_no_grants');
  }
});
</script>

<template>
  <ContentEditCard
    :title="title"
    :description="$t('sales_organisations.rep_reach_description')"
  >
    <Feedback v-if="unsavedChanges" type="info" class="mb-4">
      <template #title>
        {{ $t('sales_organisations.rep_reach_unsaved') }}
      </template>
    </Feedback>
    <!-- Keyed on the rep: a Simple-mode TableView reads `show-search` only once, so a create remounts it with the search. -->
    <TableView
      :key="saved?._id ?? 'new'"
      v-model:pagination="pagination"
      v-model:search="searchInput"
      data-source="server"
      entity-key="company"
      :mode="TableMode.Simple"
      :columns="columns"
      :data="rows"
      :row-count="total"
      :loading="pending"
      :page-sizes="PAGE_SIZES"
      :show-search="!!saved"
      :empty-description="emptyReason"
      :error="!!error"
      :on-retry="refresh"
    />
  </ContentEditCard>
</template>
