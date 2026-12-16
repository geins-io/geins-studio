<script setup lang="ts">
import type { SalesGrant } from '#shared/types';
import { formatSalesSource } from '#shared/utils/sales-district';
import type { UseSalesRepGrantOptionsReturnType } from '@/composables/customers/useSalesRepGrantOptions';

/**
 * The rep's own districts: a checkbox per district. The organisation's show
 * checked and disabled ("From organisation"); a read-only rep grant shows
 * locked. The picked ids are the rep's draft (`v-model`), saved with the page.
 */
const props = defineProps<{
  organizationName: string;
  /** The organisation's saved districts. */
  organizationGrants?: SalesGrant[];
  /** The rep's saved districts: their read-only flags. */
  savedGrants?: SalesGrant[];
  /** The page's district list, shared by every rep. */
  grantOptions: UseSalesRepGrantOptionsReturnType;
}>();

const districtIds = defineModel<string[]>({ required: true });

const { t } = useI18n();
const {
  districts,
  districtsLoading: loading,
  districtsError: error,
  loadDistricts,
  ensureLoaded,
} = props.grantOptions;
ensureLoaded();

const rows = computed(() =>
  salesRepDistrictRows(
    districts.value,
    props.organizationGrants,
    props.savedGrants,
    districtIds.value,
  ),
);

const description = computed(() =>
  props.organizationGrants?.length
    ? t('sales_organisations.rep_districts_description_organisation', {
        name: props.organizationName,
      })
    : t('sales_organisations.rep_districts_description'),
);

const toggle = (id: string, on: boolean) => {
  const row = rows.value.find((r) => r._id === id);
  if (!row || row.fromOrganization || row.locked) return;
  districtIds.value = on
    ? [...districtIds.value, id]
    : districtIds.value.filter((districtId) => districtId !== id);
};
</script>

<template>
  <ContentEditCard :title="$t('district', 2)" :description="description">
    <div v-if="loading" class="space-y-2">
      <Skeleton v-for="i in 3" :key="i" class="h-11 w-full rounded-lg" />
    </div>

    <Card v-else-if="error">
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
            <ButtonIcon icon="retry" variant="secondary" @click="loadDistricts">
              {{ $t('retry') }}
            </ButtonIcon>
          </EmptyContent>
        </Empty>
      </CardContent>
    </Card>

    <p v-else-if="!rows.length" class="text-muted-foreground text-sm">
      {{ $t('sales_organisations.rep_no_districts') }}
    </p>

    <ul v-else class="divide-y rounded-lg border" data-test="rep-districts">
      <li v-for="row in rows" :key="row._id">
        <label
          class="flex items-center gap-3 px-3 py-2.5 text-sm"
          :class="
            row.fromOrganization || row.locked
              ? ''
              : 'hover:bg-muted/50 cursor-pointer'
          "
        >
          <Checkbox
            :model-value="row.checked"
            :disabled="row.fromOrganization || row.locked"
            @update:model-value="toggle(row._id, $event === true)"
          />
          <span class="min-w-0 flex-1 truncate">{{ row.name }}</span>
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
          <span class="text-muted-foreground shrink-0 text-xs tabular-nums">
            {{
              $t(
                'nr_of_entity',
                { entityKey: 'company', count: row.accountCount },
                row.accountCount,
              )
            }}
          </span>
        </label>
      </li>
    </ul>
  </ContentEditCard>
</template>
