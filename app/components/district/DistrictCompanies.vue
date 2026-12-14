<script setup lang="ts">
import type {
  CustomerCompanySummary,
  SalesDistrictPlacedAccount,
} from '#shared/types';
import { entityEditUrl, entityListUrl } from '#shared/utils/entities';
import {
  districtCompanyMoves,
  formatSalesSource,
} from '#shared/utils/sales-district';

/**
 * The district's companies as a picker: quick add from every company (each
 * shows its current district), remove with ×. The picked ids are panel state
 * (`v-model`); `DistrictPanel` saves the difference. A company is in at most
 * one district, so the moves and the companies left without one are named
 * before Save. Read-only placements are locked; a read-only district locks it all.
 */
const props = defineProps<{
  districtId: string;
  /** Every company, with its current district. */
  companies: CustomerCompanySummary[];
  /** The district's saved companies. */
  placed: SalesDistrictPlacedAccount[];
  /** A read-only district: nothing can be added or removed. */
  readOnly?: boolean;
  /** The saved count, shown while loading. */
  count?: number;
  /**
   * Unsaved changes in the panel: links would leave the page and lose them, so
   * they're off until Save.
   */
  dirty?: boolean;
  loading?: boolean;
  error?: boolean;
  /** The quick add's companies: loaded apart from the placed ones. */
  candidatesLoading?: boolean;
  candidatesError?: boolean;
}>();

const picked = defineModel<string[]>({ default: () => [] });
const emit = defineEmits<{ retry: []; 'retry-candidates': [] }>();

const PAGE_SIZE = 20;

const { t } = useI18n();

const search = ref('');
const shown = ref(PAGE_SIZE);

const companiesById = computed(
  () => new Map(props.companies.map((company) => [company._id, company])),
);
const placedById = computed(
  () => new Map(props.placed.map((company) => [company._id, company])),
);

// Placed ones fall back to their own row, in case the company list lags behind.
const rows = computed(() =>
  picked.value.map((id) => {
    const company = companiesById.value.get(id);
    const placement = placedById.value.get(id);
    return {
      _id: id,
      name: company?.name ?? placement?.name ?? id,
      externalId: company?.externalId ?? placement?.externalId ?? '',
      active: company?.active ?? placement?.active ?? true,
      salesDistrictId: company?.salesDistrictId ?? '',
      salesDistrictName: company?.salesDistrictName ?? '',
      lockedBy: placement?.readOnly ? placement.source : undefined,
    };
  }),
);
const filteredRows = computed(() => {
  const term = search.value.trim().toLowerCase();
  if (!term) return rows.value;
  return rows.value.filter((row) =>
    [row.name, row.externalId].some((text) =>
      text.toLowerCase().includes(term),
    ),
  );
});
const visibleRows = computed(() => filteredRows.value.slice(0, shown.value));

const moving = computed(() =>
  districtCompanyMoves(rows.value, props.districtId),
);
const leaving = computed(() =>
  props.placed.filter((company) => !picked.value.includes(company._id)),
);

watch(search, () => (shown.value = PAGE_SIZE));
watch(
  () => props.districtId,
  () => {
    search.value = '';
    shown.value = PAGE_SIZE;
  },
);

function add(id: string) {
  if (props.readOnly || picked.value.includes(id)) return;
  // First, so a new pick shows even behind "Show more".
  picked.value = [id, ...picked.value];
}
function remove(id: string) {
  if (props.readOnly || placedById.value.get(id)?.readOnly) return;
  picked.value = picked.value.filter((pickedId) => pickedId !== id);
}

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
const leavesDescription = computed(() =>
  t('districts.leaves_description', {
    companies: leaving.value.map((company) => company.name).join(', '),
  }),
);
</script>

<template>
  <section>
    <ContentCardHeader
      size="md"
      heading-level="h3"
      :title="`${$t('company', 2)} (${loading || error ? (count ?? placed.length) : picked.length})`"
      :description="$t('districts.companies_description')"
    />

    <div v-if="loading" class="mt-4 space-y-2">
      <Skeleton v-for="i in 3" :key="i" class="h-11 w-full rounded-lg" />
    </div>

    <Card v-else-if="error" class="mt-4">
      <CardContent class="p-0">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="destructive">
              <LucideTriangleAlert />
            </EmptyMedia>
            <EmptyTitle>{{ $t('feedback_error') }}</EmptyTitle>
            <EmptyDescription>{{ $t('error_try_again') }}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <ButtonIcon icon="retry" variant="secondary" @click="emit('retry')">
              {{ $t('retry') }}
            </ButtonIcon>
          </EmptyContent>
        </Empty>
      </CardContent>
    </Card>

    <template v-else>
      <template v-if="!readOnly">
        <Skeleton
          v-if="candidatesLoading"
          class="mt-4 h-10 w-full rounded-lg"
        />
        <div
          v-else-if="candidatesError"
          class="mt-4 flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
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
        <SelectorQuickAdd
          v-else
          class="mt-4"
          :entities="companies"
          :selection="picked"
          entity-key="company"
          :show-image="false"
          data-test="district-company-quick-add"
          @add="add"
          @remove="remove"
        >
          <template #meta="{ entity }">
            <template v-if="entity.externalId">
              {{ entity.externalId }} ·
            </template>
            {{
              entity.salesDistrictName ||
              $t('no_entity', { entityKey: 'district' })
            }}
          </template>
        </SelectorQuickAdd>
      </template>

      <Feedback
        v-if="moving.length"
        type="warning"
        class="mt-4"
        data-test="district-moves"
      >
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
        class="mt-4"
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
        <template #description>{{ leavesDescription }}</template>
      </Feedback>

      <p v-if="!picked.length" class="text-muted-foreground mt-4 text-sm">
        {{ $t('districts.no_companies') }}
      </p>

      <template v-else>
        <!-- Stays while a term is set, or removing below the threshold would strand the filter. -->
        <div v-if="picked.length > PAGE_SIZE || search" class="relative mt-4">
          <Input
            v-model="search"
            class="w-full pl-8"
            :placeholder="$t('search_entity', { entityKey: 'company' }, 2)"
          />
          <span
            class="absolute inset-y-0 start-0 flex items-center justify-center px-3"
          >
            <LucideSearch class="text-foreground size-4" aria-hidden="true" />
          </span>
        </div>

        <p
          v-if="!filteredRows.length"
          class="text-muted-foreground mt-4 text-sm"
        >
          {{ $t('no_entity_found', { entityKey: 'company' }, 2) }}
        </p>
        <ul v-else class="mt-4 space-y-2">
          <li
            v-for="row in visibleRows"
            :key="row._id"
            class="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm"
          >
            <span v-if="dirty" class="min-w-0 flex-1 truncate">
              {{ row.name }}
            </span>
            <NuxtLink
              v-else
              :to="entityEditUrl('company', row._id)"
              class="link-text min-w-0 flex-1 truncate"
            >
              {{ row.name }}
            </NuxtLink>
            <span
              v-if="row.externalId"
              class="text-muted-foreground shrink-0 text-xs"
            >
              {{ row.externalId }}
            </span>
            <Badge
              v-if="row.salesDistrictId && row.salesDistrictId !== districtId"
              variant="warning"
              class="shrink-0"
            >
              {{
                $t('districts.moves_from', {
                  district: row.salesDistrictName || row.salesDistrictId,
                })
              }}
            </Badge>
            <StatusBadge v-if="!row.active" :status="false" />
            <TooltipProvider v-if="row.lockedBy" :delay-duration="100">
              <Tooltip>
                <TooltipTrigger as-child>
                  <LucideLock
                    class="text-muted-foreground size-4 shrink-0"
                    :aria-label="
                      $t('districts.read_only_tooltip', {
                        source: formatSalesSource(row.lockedBy),
                      })
                    "
                  />
                </TooltipTrigger>
                <TooltipContent>
                  {{
                    $t('districts.read_only_tooltip', {
                      source: formatSalesSource(row.lockedBy),
                    })
                  }}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Button
              v-else-if="!readOnly"
              variant="ghost"
              size="icon"
              class="size-7 shrink-0"
              :aria-label="$t('remove_entity', { entityKey: 'company' })"
              @click="remove(row._id)"
            >
              <LucideX class="size-3.5" aria-hidden="true" />
            </Button>
          </li>
        </ul>
        <Button
          v-if="filteredRows.length > visibleRows.length"
          variant="secondary"
          size="sm"
          class="mt-3"
          @click="shown += PAGE_SIZE"
        >
          {{ $t('show_more') }}
        </Button>
      </template>

      <Button
        v-if="placed.length && !dirty"
        as-child
        variant="secondary"
        size="sm"
        class="mt-4"
      >
        <NuxtLink :to="companiesListUrl" data-test="district-open-companies">
          {{ $t('districts.open_in_companies') }}
        </NuxtLink>
      </Button>
    </template>
  </section>
</template>
