<script setup lang="ts">
import type {
  CustomerCompanyOption,
  EntityBase,
  SalesDistrictPlacedAccount,
} from '#shared/types';
import { TableMode } from '#shared/types';
import { entityListUrl } from '#shared/utils/entities';
import {
  districtCompanyMoves,
  formatSalesSource,
  type DistrictCompanyDiff,
} from '#shared/utils/sales-district';
import type { ColumnDef } from '@tanstack/vue-table';
import { LucideBuilding2 } from '#components';

/**
 * The district page's Companies card: quick add from every company, then a
 * table with remove. The picked ids are the page's draft (`v-model`), saved
 * with the page. A company is in at most one district, so the ones that move
 * here and the ones left without a district are named before Save. Read-only
 * placements are locked; a read-only district locks it all.
 */
const props = defineProps<{
  districtId: string;
  /** Every company, with its current district (`useCompanyOptions`). */
  companies: CustomerCompanyOption[];
  /** The district's saved companies. */
  placed: SalesDistrictPlacedAccount[];
  /** What Save adds and removes. */
  changes: DistrictCompanyDiff;
  /** A read-only district: nothing can be added or removed. */
  readOnly?: boolean;
  loading?: boolean;
  error?: boolean;
  /** The quick add's companies: loaded apart from the placed ones. */
  candidatesLoading?: boolean;
  candidatesError?: boolean;
}>();

const picked = defineModel<string[]>({ default: () => [] });
const emit = defineEmits<{ retry: []; 'retry-candidates': [] }>();

interface CompanyRow extends Pick<EntityBase, '_id'> {
  name: string;
  externalId: string;
  active: boolean;
  /** The system that maintains the placement, when it's read-only. */
  lockedBy: string;
}

const { t } = useI18n();
const { getColumns, addActionsColumn } = useColumns<CompanyRow>();

const companiesById = computed(
  () => new Map(props.companies.map((company) => [company._id, company])),
);
const placedById = computed(
  () => new Map(props.placed.map((company) => [company._id, company])),
);

// Placed ones fall back to their own row, in case the company list lags behind.
const rows = computed(() =>
  picked.value.map((id): CompanyRow => {
    const company = companiesById.value.get(id);
    const placement = placedById.value.get(id);
    return {
      _id: id,
      name: company?.name ?? placement?.name ?? id,
      externalId: company?.externalId ?? placement?.externalId ?? '',
      active: company?.active ?? placement?.active ?? true,
      lockedBy: placement?.readOnly ? placement.source : '',
    };
  }),
);

// Every company on one page: a remove hands the table a new array, and TanStack
// would jump back to page 1.
const pageSize = computed(() => Math.max(rows.value.length, 30));

// Only what's added: the company list still names the old district of one that
// was just saved here.
const moving = computed(() =>
  districtCompanyMoves(
    props.changes.add.flatMap((id) => companiesById.value.get(id) ?? []),
    props.districtId,
  ),
);
const leaving = computed(() =>
  props.changes.remove.map((id) => placedById.value.get(id)?.name ?? id),
);

function add(id: string) {
  if (picked.value.includes(id)) return;
  // First, so a new pick shows at the top of a long table.
  picked.value = [id, ...picked.value];
}
function remove(id: string) {
  if (props.readOnly || placedById.value.get(id)?.readOnly) return;
  picked.value = picked.value.filter((pickedId) => pickedId !== id);
}

const maintainedIn = (source: string) =>
  t('districts.read_only_tooltip', { source: formatSalesSource(source) });

const columns = computed<ColumnDef<CompanyRow>[]>(() =>
  addActionsColumn(
    // Built from a fixed row, so the columns don't wait for the companies.
    getColumns(
      [{ _id: '', name: '', externalId: '', active: true, lockedBy: '' }],
      {
        sortable: false,
        includeColumns: ['name', 'externalId', 'active'],
        columnTypes: { name: 'link' },
        linkColumns: { name: { entityKey: 'company', idField: '_id' } },
        columnTitles: {
          name: t('company'),
          externalId: t('customer_number'),
          active: t('status'),
        },
        columnLocks: {
          name: (row) =>
            row.lockedBy ? maintainedIn(row.lockedBy) : undefined,
        },
      },
    ),
    {
      disabled: ({ original }) => !!props.readOnly || !!original.lockedBy,
      ariaLabel: ({ original }) =>
        t('sales_organisations.rep_remove_company', { name: original.name }),
      onDelete: (row: CompanyRow) => remove(row._id),
    },
    'delete',
  ),
);

const companiesListUrl = computed(() => ({
  path: entityListUrl('company'),
  query: { district: props.districtId },
}));
const movesDescription = computed(() =>
  t('districts.moves_description', {
    companies: moving.value
      .map((company) =>
        t('districts.moves_from_name', {
          name: company.name,
          district: company.salesDistrictName || company.salesDistrictId,
        }),
      )
      .join(', '),
  }),
);

// Picks need the saved companies to compare with.
const canPick = computed(() => !props.readOnly && !props.error);
// A reload keeps the quick add in place.
const quickAddLoading = computed(
  () => props.loading || (props.candidatesLoading && !props.companies.length),
);
</script>

<template>
  <ContentEditCard
    :title="$t('company', 2)"
    :description="$t('districts.companies_description')"
  >
    <template v-if="canPick" #header-action>
      <Skeleton v-if="quickAddLoading" class="h-9 w-60 lg:w-96" />
      <CompanyQuickAdd
        v-else-if="!candidatesError"
        class="sm:w-60! lg:w-96!"
        :companies="companies"
        :selection="picked"
        data-test="district-company-quick-add"
        @add="add"
        @remove="remove"
      />
    </template>

    <div class="flex flex-col gap-4">
      <div
        v-if="canPick && !quickAddLoading && candidatesError"
        class="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
      >
        <span class="text-muted-foreground">
          {{ $t('feedback_error') }}. {{ $t('error_try_again') }}
        </span>
        <ButtonIcon
          icon="retry"
          variant="secondary"
          size="sm"
          @click="emit('retry-candidates')"
        >
          {{ $t('retry') }}
        </ButtonIcon>
      </div>

      <Feedback v-if="moving.length" type="warning" data-test="district-moves">
        <template #title>
          {{
            $t('districts.moves_title', { count: moving.length }, moving.length)
          }}
        </template>
        <template #description>{{ movesDescription }}</template>
      </Feedback>
      <Feedback
        v-if="leaving.length"
        type="warning"
        data-test="district-leaves"
      >
        <template #title>
          {{
            $t(
              'districts.leaves_title',
              { count: leaving.length },
              leaving.length,
            )
          }}
        </template>
        <template #description>
          {{
            $t('districts.leaves_description', {
              companies: leaving.join(', '),
            })
          }}
        </template>
      </Feedback>

      <div>
        <TableView
          entity-key="company"
          :mode="TableMode.Simple"
          :columns="columns"
          :data="rows"
          :page-size="pageSize"
          :loading="loading"
          :error="error"
          :on-retry="() => emit('retry')"
          :show-search="true"
          :searchable-fields="['name', 'externalId']"
          :empty-icon="LucideBuilding2"
          :empty-description="$t('districts.no_companies')"
        />
      </div>

      <Button
        v-if="placed.length"
        as-child
        variant="secondary"
        size="sm"
        class="self-start"
      >
        <NuxtLink :to="companiesListUrl" data-test="district-open-companies">
          {{ $t('districts.open_in_companies') }}
        </NuxtLink>
      </Button>
    </div>
  </ContentEditCard>
</template>
