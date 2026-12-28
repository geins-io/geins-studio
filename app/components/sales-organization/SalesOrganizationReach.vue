<script setup lang="ts">
import {
  TableMode,
  type FlagText,
  type SalesOrganizationAccount,
} from '#shared/types';
import { pagedToBatchResult } from '#shared/utils/sales-district';
import type { ColumnDef } from '@tanstack/vue-table';
import { LucideBuilding2 } from '#components';

/**
 * "Covers": every active company the organisation's own grants reach,
 * as last saved, and how. Read-only and paged on the server: an organisation
 * can reach thousands. Each rep's own companies are on the rep's page.
 */
const props = defineProps<{
  organizationId: string;
  organizationName: string;
  /** Saved state: the list follows the last save. */
  active: boolean;
  grantCount: number;
  /** The page has grant changes that aren't saved yet. */
  unsavedGrants: boolean;
  /** `useAsyncData` key, so the page can refresh it after Save. */
  fetchKey: string;
}>();

type ReachRow = Pick<SalesOrganizationAccount, '_id' | 'name' | 'access'> & {
  customerNumber: string;
  district: string;
  country: FlagText;
};

const { t } = useI18n();
const { customerApi } = useGeinsRepository();
const accountStore = useAccountStore();
const { getColumns } = useColumns<ReachRow>();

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

const accessLabel = (access: string) => {
  const key = salesOrganizationAccessKey(access);
  return key ? t(key) : access;
};

const rows = computed<ReachRow[]>(() =>
  items.value.map((account) => ({
    _id: account._id,
    name: account.name || account._id,
    customerNumber: account.externalId || '–',
    district: account.salesDistrictName || '–',
    country: {
      code: account.country ?? '',
      label: accountStore.getCountryNameById(account.country ?? '') || '–',
    },
    access: accessLabel(account.access),
  })),
);

// Built from a fixed row: an empty page would leave `getColumns` no keys.
const columns = computed<ColumnDef<ReachRow>[]>(() =>
  getColumns(
    [
      {
        _id: '',
        name: '',
        customerNumber: '',
        district: '',
        country: { code: '', label: '' },
        access: '',
      },
    ],
    {
      sortable: false,
      excludeColumns: ['_id'],
      columnTypes: { name: 'link', country: 'flag' },
      linkColumns: { name: { entityKey: 'company', idField: '_id' } },
      columnTitles: {
        name: t('company'),
        customerNumber: t('customer_number'),
        district: t('district'),
        country: t('country'),
        access: t('sales_organisations.access'),
      },
    },
  ),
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
    :title="$t('sales_organisations.covers_title')"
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
      :data="rows"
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
