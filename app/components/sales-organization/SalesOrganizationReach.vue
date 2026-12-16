<script setup lang="ts">
import { TableMode, type SalesOrganizationAccount } from '#shared/types';
import { entityEditUrl } from '#shared/utils/entities';
import { pagedToBatchResult } from '#shared/utils/sales-district';
import type { ColumnDef, Table } from '@tanstack/vue-table';
import { LucideBuilding2, NuxtLink } from '#components';

/**
 * "Can act for": every active company the organisation's own grants reach,
 * as last saved, and how. Read-only and paged on the server: an organisation
 * can reach thousands. Each rep's own companies are on the rep's page.
 */
const props = defineProps<{
  organizationId: string;
  organizationName: string;
  /** The saved reach count, for the title; null while unknown. */
  total: number | null;
  /** Saved state: the list follows the last save. */
  active: boolean;
  grantCount: number;
  /** The page has grant changes that aren't saved yet. */
  unsavedGrants: boolean;
  /** `useAsyncData` key, so the page can refresh it after Save. */
  fetchKey: string;
}>();

const { t } = useI18n();
const { customerApi } = useGeinsRepository();
const { getBasicHeaderStyle, getBasicCellStyle } =
  useColumns<SalesOrganizationAccount>();

const reason = computed(() =>
  salesOrganizationReachEmptyReason({
    active: props.active,
    grantCount: props.grantCount,
  }),
);

// The API sorts by name, then id, and takes no sort.
const {
  items,
  total: rowCount,
  pending,
  error,
  searchInput,
  pagination,
  hasActiveQuery,
  refresh,
} = useListQuery<SalesOrganizationAccount, Record<string, never>>({
  key: props.fetchKey,
  fetcher: async ({ page, pageSize, search }, { signal }) =>
    pagedToBatchResult(
      await customerApi.salesOrganization
        .id(props.organizationId)
        .accounts({ page, pageSize, ...(search && { search }) }, { signal }),
    ),
  defaults: { filters: {} },
});

const header =
  (title: string) =>
  ({ table }: { table: Table<SalesOrganizationAccount> }) =>
    h('div', { class: getBasicHeaderStyle(table) }, title);
const textColumn = (
  id: keyof SalesOrganizationAccount,
  title: string,
): ColumnDef<SalesOrganizationAccount> => ({
  id,
  enableSorting: false,
  header: header(title),
  cell: ({ table, row }) =>
    h(
      'div',
      { class: getBasicCellStyle(table) },
      String(row.original[id] ?? '') || '–',
    ),
});
const accessLabel = (access: string) => {
  const key = salesOrganizationAccessKey(access);
  return key ? t(key) : access;
};

const columns: ColumnDef<SalesOrganizationAccount>[] = [
  {
    id: 'name',
    enableSorting: false,
    header: header(t('company')),
    cell: ({ table, row }) =>
      h(
        'div',
        { class: getBasicCellStyle(table) },
        h(
          NuxtLink,
          {
            to: entityEditUrl('company', row.original._id),
            class: 'link-text',
          },
          () => row.original.name,
        ),
      ),
  },
  textColumn('externalId', t('customer_number')),
  textColumn('salesDistrictName', t('district')),
  textColumn('country', t('country')),
  {
    id: 'access',
    enableSorting: false,
    header: header(t('sales_organisations.access')),
    cell: ({ table, row }) =>
      h(
        'div',
        { class: getBasicCellStyle(table) },
        accessLabel(row.original.access),
      ),
  },
];

// A reason means none, whatever the API counts for an inactive one.
const count = computed(() => (reason.value ? 0 : props.total));
const title = computed(() =>
  count.value === null
    ? t('sales_organisations.reach_title')
    : t('sales_organisations.reach_title_count', { count: count.value }),
);
const reasonDescription = computed(() =>
  reason.value === 'inactive'
    ? t('sales_organisations.reach_inactive', { name: props.organizationName })
    : t('sales_organisations.reach_no_grants'),
);
</script>

<template>
  <ContentEditCard
    :create-mode="false"
    :title="title"
    :description="
      $t('sales_organisations.reach_description', {
        name: props.organizationName,
      })
    "
  >
    <Feedback
      v-if="unsavedGrants"
      type="info"
      class="mb-4"
      data-test="reach-unsaved"
    >
      <template #title>{{ $t('unsaved_changes') }}</template>
      <template #description>
        {{
          $t('sales_organisations.reach_unsaved', {
            name: props.organizationName,
          })
        }}
      </template>
    </Feedback>
    <Empty v-if="reason" class="border" data-test="reach-empty-reason">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <LucideBuilding2 />
        </EmptyMedia>
        <EmptyTitle>
          {{ $t('no_entity', { entityKey: 'company' }, 2) }}
        </EmptyTitle>
        <EmptyDescription>{{ reasonDescription }}</EmptyDescription>
      </EmptyHeader>
    </Empty>
    <TableView
      v-else
      v-model:pagination="pagination"
      v-model:search="searchInput"
      data-source="server"
      :mode="TableMode.Simple"
      :show-search="true"
      entity-key="company"
      :columns="columns"
      :data="items"
      :row-count="rowCount"
      :loading="pending"
      :filtered="hasActiveQuery"
      :error="!!error"
      :on-retry="refresh"
      :pinned-state="null"
      :empty-icon="LucideBuilding2"
      :empty-description="$t('sales_organisations.reach_empty')"
      :empty-filtered-text="$t('sales_organisations.reach_no_match')"
    />
  </ContentEditCard>
</template>
