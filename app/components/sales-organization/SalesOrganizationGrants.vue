<script setup lang="ts">
import type {
  CustomerCompanyOption,
  EntityBaseWithName,
  SalesGrant,
  SalesOrganization,
  SalesOrganizationGrantIds,
  SelectorList,
  SelectorSelectionInternal,
} from '#shared/types';
import { SelectorMode, SelectorSelectionType } from '#shared/types';
import { formatSalesSource } from '#shared/utils/sales-district';

/**
 * "Companies they sell to": the sales organisation's own grants. Every rep in
 * the organisation can act for them, on top of their own. Quick add picks
 * single companies; Browse picks districts and companies. A company a picked
 * district already gives isn't offered on its own. The picks are the page's
 * draft, saved with its Save.
 */
const props = defineProps<{
  organizationName: string;
  /** The organisation as saved: its read-only grants can't be removed. */
  savedGrants?: Pick<SalesOrganization, 'districts' | 'accounts'>;
  districts: Pick<EntityBaseWithName, '_id' | 'name'>[];
  /** Every company, from `useCompanyOptions`. */
  companies: CustomerCompanyOption[];
  companiesLoading?: boolean;
  companiesError?: boolean;
}>();

const grants = defineModel<SalesOrganizationGrantIds>('grants', {
  required: true,
});
const emit = defineEmits<{ retry: [] }>();

interface DistrictRow extends Pick<EntityBaseWithName, '_id' | 'name'> {
  /** Active companies in it. */
  companyCount: number;
}
interface CompanyRow extends Pick<
  CustomerCompanyOption,
  '_id' | 'name' | 'externalId' | 'salesDistrictId'
> {
  /** Its name, or "No district". */
  district: string;
}

const { t } = useI18n();

const companiesLoaded = computed(
  () => !props.companiesLoading && !props.companiesError,
);
const districtNames = computed(
  () => new Map(props.districts.map((d) => [d._id, d.name])),
);
// The company's own district name first, as the district list may not be in.
const districtNameOf = (
  company: Pick<CustomerCompanyOption, 'salesDistrictId' | 'salesDistrictName'>,
) =>
  company.salesDistrictName ||
  districtNames.value.get(company.salesDistrictId) ||
  company.salesDistrictId;

const readOnlyIds = computed<SalesOrganizationGrantIds>(() => ({
  districtIds: salesGrantIds(
    props.savedGrants?.districts?.filter((grant) => grant.readOnly),
  ),
  accountIds: salesGrantIds(
    props.savedGrants?.accounts?.filter((grant) => grant.readOnly),
  ),
}));

/** Why a grant can't be removed, by id: "Maintained in Visma". */
const lockReasons = (saved: SalesGrant[] = []) =>
  new Map(
    saved
      .filter((grant) => grant.readOnly)
      .map((grant) => [
        grant._id,
        t('districts.read_only_tooltip', {
          source: formatSalesSource(grant.source),
        }),
      ]),
  );
const districtLocks = computed(() => lockReasons(props.savedGrants?.districts));
const companyLocks = computed(() => lockReasons(props.savedGrants?.accounts));

const quickAddCompanies = computed(() =>
  props.companies.filter(
    (company) =>
      !grants.value.accountIds.includes(company._id) &&
      !isCoveredCompany(company, grants.value.districtIds),
  ),
);
const total = computed(() =>
  grantedCompanyCount(grants.value, props.companies),
);

const addCompany = (id: string) => {
  if (grants.value.accountIds.includes(id)) return;
  grants.value = {
    ...grants.value,
    accountIds: [...grants.value.accountIds, id],
  };
};
const removeCompany = (id: string) => {
  if (readOnlyIds.value.accountIds.includes(id)) return;
  grants.value = {
    ...grants.value,
    accountIds: grants.value.accountIds.filter((x) => x !== id),
  };
};

// SELECTION: the districts and companies as the selector's own lists
const grantIdsFrom = (
  selection: SelectorSelectionInternal,
): SalesOrganizationGrantIds => ({
  districtIds: selection.lists?.district ?? [],
  accountIds: selection.lists?.company ?? [],
});
const selection = computed<SelectorSelectionInternal>({
  get: () => ({
    lists: {
      district: grants.value.districtIds,
      company: grants.value.accountIds,
    },
  }),
  set: (value) => (grants.value = grantIdsFrom(value)),
});

const districtRows = computed<DistrictRow[]>(() => {
  const counts = districtCompanyCounts(props.companies);
  return props.districts.map((district) => ({
    _id: district._id,
    name: district.name,
    companyCount: counts.get(district._id) ?? 0,
  }));
});
const companyRows = computed<CompanyRow[]>(() =>
  props.companies.map((company) => ({
    _id: company._id,
    name: company.name,
    externalId: company.externalId,
    district:
      districtNameOf(company) || t('no_entity', { entityKey: 'district' }),
    salesDistrictId: company.salesDistrictId,
  })),
);

// Both column sets are built from a fixed row, so they don't wait for the rows.
const { getColumns: getDistrictColumns } = useColumns<DistrictRow>();
const districtColumns = computed(() =>
  getDistrictColumns([{ _id: '', name: '', companyCount: 0 }], {
    selectable: true,
    includeColumns: ['name', 'companyCount'],
    columnTitles: { name: t('district'), companyCount: t('company', 2) },
    columnSizes: { companyCount: 200 },
    columnLocks: { name: (row) => districtLocks.value.get(row._id) },
  }),
);

const { getColumns: getCompanyColumns, getBasicCellStyle } =
  useColumns<CompanyRow>();
const companyColumns = computed(() => {
  const columns = getCompanyColumns(
    [{ _id: '', name: '', externalId: '', district: '', salesDistrictId: '' }],
    {
      selectable: true,
      includeColumns: ['name', 'externalId', 'district'],
      columnTitles: {
        name: t('company'),
        externalId: t('customer_number'),
        district: t('district'),
      },
      columnSizes: { externalId: 160, district: 200 },
      columnLocks: { name: (row) => companyLocks.value.get(row._id) },
    },
  );
  const districtColumn = columns.find((column) => column.id === 'district');
  if (districtColumn) {
    districtColumn.cell = ({ table, row }) => {
      const { _id, district } = row.original;
      // A row that can't be picked is read-only or comes with its district.
      const covered =
        !row.getCanSelect() && !readOnlyIds.value.accountIds.includes(_id);
      return h(
        'div',
        {
          class: cn(
            getBasicCellStyle(table),
            covered && 'text-muted-foreground',
          ),
        },
        covered
          ? t('sales_organisations.through_district_name', { district })
          : district,
      );
    };
  }
  return columns;
});

const lists = computed<SelectorList[]>(() => [
  {
    id: 'district',
    rows: districtRows.value,
    columns: districtColumns.value,
    fixedIds: readOnlyIds.value.districtIds,
  },
  {
    id: 'company',
    rows: companyRows.value,
    columns: companyColumns.value,
    searchableFields: ['name', 'externalId'],
    fixedIds: readOnlyIds.value.accountIds,
    isCovered: (company: CompanyRow, picks) =>
      isCoveredCompany(company, picks.district ?? []),
    tagLabel: (count) =>
      t('sales_organisations.grants_companies_tag', { count }, count),
  },
]);

// Browse drops the companies a picked district gives, so it says so first.
const droppedMessage = (draft: SelectorSelectionInternal) => {
  const draftIds = grantIdsFrom(draft);
  const { districtIds, accountIds } = coveredCompanies(
    draftIds.accountIds.filter(
      (id) => !readOnlyIds.value.accountIds.includes(id),
    ),
    draftIds.districtIds,
    props.companies,
  );
  const count = accountIds.length;
  if (!count) return undefined;
  if (districtIds.length > 1) {
    return t('sales_organisations.grants_dropped_districts', { count });
  }
  const company = props.companies.find((c) => c._id === accountIds[0]);
  return t(
    'sales_organisations.grants_dropped_district',
    { count, district: company ? districtNameOf(company) : '' },
    count,
  );
};
</script>

<template>
  <ContentEditCard
    :create-mode="false"
    :title="$t('sales_organisations.grants_title')"
    :description="
      $t('sales_organisations.grants_description', {
        name: props.organizationName,
      })
    "
  >
    <template #header-action>
      <Skeleton v-if="companiesLoading" class="h-9 w-full sm:w-60 lg:w-96" />
      <CompanyQuickAdd
        v-else-if="companiesLoaded"
        class="sm:w-60! lg:w-96!"
        :companies="quickAddCompanies"
        :selection="grants.accountIds"
        data-test="grants-quick-add"
        @add="addCompany"
        @remove="removeCompany"
      />
    </template>

    <div
      v-if="companiesError"
      class="mb-4 flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
      data-test="grants-companies-error"
    >
      <span class="text-muted-foreground">
        {{ $t('feedback_error') }}. {{ $t('error_try_again') }}
      </span>
      <ButtonIcon
        icon="retry"
        variant="secondary"
        size="sm"
        @click="emit('retry')"
      >
        {{ $t('retry') }}
      </ButtonIcon>
    </div>

    <div>
      <SelectorSelection
        v-model:selection="selection"
        :type="SelectorSelectionType.Include"
        :mode="SelectorMode.Simple"
        entity-key="company"
        :lists="lists"
        :browse-disabled="!companiesLoaded"
        :save-warning="droppedMessage"
      >
        <template #empty>
          <p class="text-muted-foreground py-1.5 text-sm">
            {{ $t('sales_organisations.grants_empty') }}
          </p>
        </template>
      </SelectorSelection>
      <p
        v-if="companiesLoaded"
        class="text-muted-foreground mt-2 text-sm"
        data-test="grants-total"
      >
        {{ $t('rows_total', { total, entityKey: 'company' }, total) }}
      </p>
    </div>
  </ContentEditCard>
</template>
