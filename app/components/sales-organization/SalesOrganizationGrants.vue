<script setup lang="ts">
import type {
  CustomerCompanyOption,
  EntityBaseWithName,
  SalesOrganizationGrantIds,
} from '#shared/types';

/**
 * "Companies they sell to": the sales organisation's own grants. Every rep in
 * the organisation can act for them, on top of their own. Quick add picks
 * single companies; Browse picks districts and companies. A company a picked
 * district already gives isn't offered on its own. The picks are the page's
 * draft, saved with its Save.
 */
const props = defineProps<{
  organizationName: string;
  districts: Pick<EntityBaseWithName, '_id' | 'name'>[];
  /** Every company, from `useCompanyOptions`. */
  companies: CustomerCompanyOption[];
  companiesLoading?: boolean;
  companiesError?: boolean;
  /** Names for picked companies while `companies` isn't loaded. */
  companyNames?: Map<string, string>;
}>();

const grants = defineModel<SalesOrganizationGrantIds>('grants', {
  required: true,
});
const emit = defineEmits<{ retry: [] }>();

const browseOpen = ref(false);

const companiesLoaded = computed(
  () => !props.companiesLoading && !props.companiesError,
);
const companiesById = computed(
  () => new Map(props.companies.map((c) => [c._id, c])),
);
const districtCounts = computed(() => districtCompanyCounts(props.companies));
const districtNames = computed(
  () => new Map(props.districts.map((d) => [d._id, d.name])),
);

const pickedDistricts = computed(() =>
  grants.value.districtIds.map((id) => ({
    id,
    name: districtNames.value.get(id) ?? id,
    count: districtCounts.value.get(id) ?? 0,
  })),
);
const pickedCompanies = computed(() =>
  grants.value.accountIds.map((id) => ({
    id,
    name:
      companiesById.value.get(id)?.name ?? props.companyNames?.get(id) ?? id,
  })),
);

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
  grants.value = {
    ...grants.value,
    accountIds: grants.value.accountIds.filter((x) => x !== id),
  };
};
const removeDistrict = (id: string) => {
  grants.value = {
    ...grants.value,
    districtIds: grants.value.districtIds.filter((x) => x !== id),
  };
};
// A company a picked district gives is dropped: the district already covers it.
const applyBrowse = (selection: SalesOrganizationGrantIds) => {
  grants.value = {
    districtIds: [...selection.districtIds],
    accountIds: dropCoveredCompanies(
      selection.accountIds,
      selection.districtIds,
      props.companies,
    ),
  };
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

    <ContentHeading>{{ $t('select') }}</ContentHeading>
    <div class="@container relative rounded-lg border px-3 py-4">
      <Button
        class="absolute top-3.5 right-3"
        :disabled="!companiesLoaded"
        data-test="grants-browse"
        @click="browseOpen = true"
      >
        {{ $t('browse') }}
      </Button>
      <div class="flex w-[calc(100%-5.5rem)] flex-col gap-3">
        <p
          v-if="!pickedDistricts.length && !pickedCompanies.length"
          class="text-muted-foreground py-1.5 text-sm"
        >
          {{ $t('sales_organisations.grants_empty') }}
        </p>
        <SelectorTags v-if="pickedDistricts.length">
          <Tag
            v-for="district in pickedDistricts"
            :key="district.id"
            removable
            data-test="grants-district-tag"
            @remove="removeDistrict(district.id)"
          >
            {{ district.name }}
            <span v-if="companiesLoaded" class="text-muted-foreground">
              ({{ district.count }})
            </span>
          </Tag>
        </SelectorTags>
        <SelectorLinkingWord
          v-if="pickedDistricts.length && pickedCompanies.length"
        >
          {{ $t('selector_ids_linking_word') }}
        </SelectorLinkingWord>
        <SelectorTags v-if="pickedCompanies.length">
          <Tag
            v-for="company in pickedCompanies"
            :key="company.id"
            :label="company.name"
            removable
            data-test="grants-company-tag"
            @remove="removeCompany(company.id)"
          />
        </SelectorTags>
      </div>
    </div>
    <p
      v-if="companiesLoaded"
      class="text-muted-foreground mt-2 text-sm"
      data-test="grants-total"
    >
      {{ $t('sales_organisations.grants_total', { count: total }, total) }}
    </p>

    <SalesOrganizationGrantPanel
      v-model:open="browseOpen"
      :selection="grants"
      :districts="districts"
      :district-counts="districtCounts"
      :companies="companies"
      @save="applyBrowse"
    />
  </ContentEditCard>
</template>
