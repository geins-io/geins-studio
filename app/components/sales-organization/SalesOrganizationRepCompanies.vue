<script setup lang="ts">
import type { SalesGrant } from '#shared/types';
import { TableMode } from '#shared/types';
import { formatSalesSource } from '#shared/utils/sales-district';
import type { UseSalesRepGrantOptionsReturnType } from '@/composables/customers/useSalesRepGrantOptions';
import type { SalesRepCompanyRow } from '@/utils/sales-rep';
import type { ColumnDef } from '@tanstack/vue-table';

/**
 * The rep's own companies: a quick add, then a table of the organisation's
 * companies and the rep's own, with who holds each. Remove is disabled on the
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

type CompanyRow = Omit<SalesRepCompanyRow, 'grantedTo'> & {
  name: string;
  district: string;
  grantedTo: string;
};

const { t } = useI18n();
const { getColumns, addActionsColumn } = useColumns<CompanyRow>();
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
      // The id if it's gone from the register.
      name: company?.name ?? row._id,
      district: company
        ? company.salesDistrictName ||
          company.salesDistrictId ||
          noDistrict.value
        : '',
      grantedTo: salesGrantedToLabel(row.grantedTo, t),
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

const columns = computed<ColumnDef<CompanyRow>[]>(() =>
  addActionsColumn(
    // Built from a fixed row, so the columns don't wait for the companies.
    getColumns(
      [
        {
          _id: '',
          name: '',
          district: '',
          grantedTo: '',
          fromOrganization: false,
          locked: false,
          source: '',
        },
      ],
      {
        sortable: false,
        includeColumns: ['name', 'district', 'grantedTo'],
        columnTitles: {
          name: t('company'),
          district: t('district'),
          grantedTo: t('sales_organisations.granted_to'),
        },
        columnSizes: { district: 180, grantedTo: 180 },
        columnLocks: {
          name: (row) => (row.locked ? maintainedIn(row.source) : undefined),
        },
      },
    ),
    {
      disabled: ({ original }) => original.fromOrganization || original.locked,
      ariaLabel: ({ original }) =>
        t('sales_organisations.rep_remove_company', { name: original.name }),
      onDelete: (row: CompanyRow) => remove(row._id),
    },
    'delete',
  ),
);
</script>

<template>
  <ContentEditCard :title="$t('company', 2)" :description="description">
    <template v-if="!error" #header-action>
      <Skeleton v-if="loading" class="h-9 w-60 lg:w-96" />
      <CompanyQuickAdd
        v-else
        class="sm:w-60! lg:w-96!"
        :companies="offered"
        :selection="accountIds"
        data-test="rep-company-quick-add"
        @add="add"
        @remove="remove"
      />
    </template>

    <!-- Without rows the card is just its header. -->
    <template v-if="error || rows.length" #default>
      <div>
        <!-- TableView shows its error only without rows. -->
        <TableView
          entity-key="company"
          :mode="TableMode.Simple"
          :columns="columns"
          :data="error ? [] : rows"
          :page-size="pageSize"
          :loading="loading"
          :error="error"
          :on-retry="() => companyOptions.load()"
        />
      </div>
    </template>
  </ContentEditCard>
</template>
