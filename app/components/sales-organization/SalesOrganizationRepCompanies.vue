<script setup lang="ts">
import type { SalesGrant } from '#shared/types';
import { TableMode } from '#shared/types';
import { formatSalesSource } from '#shared/utils/sales-district';
import type { UseSalesRepGrantOptionsReturnType } from '@/composables/customers/useSalesRepGrantOptions';
import type { SalesRepCompanyRow } from '@/utils/sales-rep';
import type { ColumnDef } from '@tanstack/vue-table';
import {
  Badge,
  ContentTextTooltip,
  LucideLock,
  TableCellDelete,
} from '#components';

/**
 * The rep's own companies: a quick add, then a table of the organisation's
 * companies ("From organisation") and the rep's own. Remove is disabled on the
 * organisation's and on read-only grants. The picked ids are the rep's draft
 * (`v-model`), saved with the page.
 */
const props = defineProps<{
  organizationName: string;
  /** The organisation's saved companies. */
  organizationGrants?: SalesGrant[];
  /** The rep's saved companies: their read-only flags. */
  savedGrants?: SalesGrant[];
  /** The page's company list, shared by every rep. */
  grantOptions: UseSalesRepGrantOptionsReturnType;
}>();

const accountIds = defineModel<string[]>({ required: true });

type CompanyRow = SalesRepCompanyRow & { name: string; district: string };

const { t } = useI18n();
const { getColumns, addActionsColumn, getBasicCellStyle } =
  useColumns<CompanyRow>();
const companyOptions = props.grantOptions.companies;
const { options, loading, error } = companyOptions;
props.grantOptions.ensureLoaded();

const companiesById = computed(
  () => new Map(options.value.map((company) => [company._id, company])),
);
const noDistrict = computed(() => t('no_entity', { entityKey: 'district' }));

const rows = computed<CompanyRow[]>(() =>
  salesRepCompanyRows(
    props.organizationGrants,
    props.savedGrants,
    accountIds.value,
  ).map((row) => {
    const company = companiesById.value.get(row._id);
    return {
      ...row,
      // The id if the companies failed to load or it's gone from the register.
      name: company?.name ?? row._id,
      district: company
        ? company.salesDistrictName ||
          company.salesDistrictId ||
          noDistrict.value
        : '',
    };
  }),
);

// Every company on one page, as before: a remove hands the table a new
// array, and TanStack would jump back to page 1.
const pageSize = computed(() => Math.max(rows.value.length, 30));

// The organisation's companies are the rep's already.
const offered = computed(() => {
  const fromOrganization = new Set(
    (props.organizationGrants ?? []).map((grant) => grant._id),
  );
  return options.value.filter((company) => !fromOrganization.has(company._id));
});

const description = computed(() =>
  props.organizationGrants?.length
    ? t('sales_organisations.rep_companies_description_organisation', {
        name: props.organizationName,
      })
    : t('sales_organisations.rep_companies_description'),
);

const isLocked = (id: string) =>
  !!props.savedGrants?.some((grant) => grant._id === id && grant.readOnly);

const add = (id: string) => {
  if (accountIds.value.includes(id)) return;
  accountIds.value = [...accountIds.value, id];
};
const remove = (id: string) => {
  if (isLocked(id)) return;
  accountIds.value = accountIds.value.filter((accountId) => accountId !== id);
};

const maintainedIn = (source: string) =>
  t('districts.read_only_tooltip', { source: formatSalesSource(source) });

const columns = computed<ColumnDef<CompanyRow>[]>(() => {
  // Built from a fixed row, so the columns don't wait for the companies.
  const cols = getColumns(
    [
      {
        _id: '',
        name: '',
        district: '',
        fromOrganization: false,
        locked: false,
        source: '',
      },
    ],
    {
      sortable: false,
      includeColumns: ['name', 'district'],
      columnTitles: { name: t('company'), district: t('district') },
      columnSizes: { district: 200 },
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

  addActionsColumn(cols, {}, 'delete');
  const actionsCol = cols.find((col) => col.id === 'actions');
  if (actionsCol) {
    // Its own cell: `addActionsColumn` gives every row the same props.
    actionsCol.cell = ({ table, row }) =>
      h(
        'div',
        {
          class: cn(
            getBasicCellStyle(table),
            'justify-center px-2.5 sm:px-2.5',
          ),
        },
        h(TableCellDelete<CompanyRow>, {
          rowData: row.original,
          disabled: row.original.fromOrganization || row.original.locked,
          ariaLabel: t('sales_organisations.rep_remove_company', {
            name: row.original.name,
          }),
          onDelete: () => remove(row.original._id),
        }),
      );
  }
  return cols;
});
</script>

<template>
  <ContentEditCard :title="$t('company', 2)" :description="description">
    <div class="flex flex-col gap-4">
      <Skeleton v-if="loading" class="h-10 w-full rounded-lg" />
      <div
        v-else-if="error"
        class="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
      >
        <span class="text-muted-foreground">
          {{ $t('feedback_error') }}. {{ $t('error_try_again') }}
        </span>
        <ButtonIcon
          icon="retry"
          variant="secondary"
          size="sm"
          @click="companyOptions.load()"
        >
          {{ $t('retry') }}
        </ButtonIcon>
      </div>
      <CompanyQuickAdd
        v-else
        :companies="offered"
        :selection="accountIds"
        data-test="rep-company-quick-add"
        @add="add"
        @remove="remove"
      />

      <TableView
        v-if="rows.length"
        entity-key="company"
        :mode="TableMode.Simple"
        :columns="columns"
        :data="rows"
        :page-size="pageSize"
        :loading="loading"
      />
    </div>
  </ContentEditCard>
</template>
