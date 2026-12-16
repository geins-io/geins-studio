<script setup lang="ts">
import type { SalesGrant } from '#shared/types';
import { companyOptionMeta } from '#shared/utils/company-options';
import { formatSalesSource } from '#shared/utils/sales-district';
import type { UseSalesRepGrantOptionsReturnType } from '@/composables/customers/useSalesRepGrantOptions';

/**
 * The rep's own companies: a quick add, the organisation's companies (with
 * "From organisation", no remove) and the rep's own, each removable unless
 * it's a read-only grant. The picked ids are the rep's draft (`v-model`),
 * saved with the page.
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

const { t } = useI18n();
const companyOptions = props.grantOptions.companies;
const { options, loading, error } = companyOptions;
props.grantOptions.ensureLoaded();

const companiesById = computed(
  () => new Map(options.value.map((company) => [company._id, company])),
);
const noDistrict = computed(() => t('no_entity', { entityKey: 'district' }));

const rows = computed(() =>
  salesRepCompanyRows(
    props.organizationGrants,
    props.savedGrants,
    accountIds.value,
  ).map((row) => {
    const company = companiesById.value.get(row._id);
    return {
      ...row,
      // The id until the companies load (or if it's gone from the register).
      name: company?.name ?? row._id,
      meta: company ? companyOptionMeta(company, noDistrict.value) : '',
    };
  }),
);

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

      <ul
        v-if="rows.length"
        class="divide-y rounded-lg border"
        data-test="rep-companies"
      >
        <li
          v-for="row in rows"
          :key="row._id"
          class="flex items-center gap-3 px-3 py-2 text-sm"
        >
          <span class="min-w-0 flex-1 truncate">{{ row.name }}</span>
          <span
            v-if="row.meta"
            class="text-muted-foreground shrink-0 truncate text-xs"
          >
            {{ row.meta }}
          </span>
          <Badge
            v-if="row.fromOrganization"
            variant="secondary"
            size="sm"
            class="shrink-0"
          >
            {{ $t('sales_organisations.district_from_organisation') }}
          </Badge>
          <TooltipProvider v-if="row.locked" :delay-duration="100">
            <Tooltip>
              <TooltipTrigger as-child>
                <LucideLock
                  class="text-muted-foreground size-4 shrink-0"
                  :aria-label="
                    $t('districts.read_only_tooltip', {
                      source: formatSalesSource(row.source),
                    })
                  "
                />
              </TooltipTrigger>
              <TooltipContent>
                {{
                  $t('districts.read_only_tooltip', {
                    source: formatSalesSource(row.source),
                  })
                }}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <Button
            v-else-if="!row.fromOrganization"
            variant="ghost"
            size="icon"
            class="size-7 shrink-0"
            :aria-label="
              $t('sales_organisations.rep_remove_company', { name: row.name })
            "
            @click="remove(row._id)"
          >
            <LucideX class="size-3.5" aria-hidden="true" />
          </Button>
        </li>
      </ul>
    </div>
  </ContentEditCard>
</template>
