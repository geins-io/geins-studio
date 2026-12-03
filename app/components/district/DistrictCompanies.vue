<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core';
import type { SalesDistrictPlacedAccount } from '#shared/types';
import { entityEditUrl } from '#shared/utils/entities';
import { toItems } from '#shared/utils/sales-district';

/**
 * Read-only, searchable list of the companies placed in a district, a page
 * at a time ("Show more"). Each links to its company page, where the district
 * is set.
 */
const props = defineProps<{
  districtId: string;
  /** Companies in the district (`accountCount`), for the heading. */
  count: number;
}>();

const PAGE_SIZE = 20;

const { customerApi } = useGeinsRepository();
const { geinsLogError } = useGeinsLog('components/district/DistrictCompanies');

const search = ref('');
const companies = ref<SalesDistrictPlacedAccount[]>([]);
const page = ref(1);
const hasNextPage = ref(false);
const loading = ref(true);
const loadingMore = ref(false);
const error = ref(false);

// Drops answers to a superseded search or district.
let requestId = 0;

async function load(nextPage = 1) {
  const id = ++requestId;
  if (nextPage === 1) loading.value = true;
  else loadingMore.value = true;
  error.value = false;
  try {
    const result = await customerApi.salesDistrict
      .id(props.districtId)
      .accounts.query(
        {
          search: search.value.trim() || undefined,
          page: nextPage,
          pageSize: PAGE_SIZE,
        },
        { suppressErrorToast: true },
      );
    if (id !== requestId) return;
    const items = toItems<SalesDistrictPlacedAccount>(result);
    companies.value = nextPage === 1 ? items : [...companies.value, ...items];
    page.value = nextPage;
    hasNextPage.value = Boolean(result?.hasNextPage) && items.length > 0;
  } catch (err) {
    if (id !== requestId) return;
    geinsLogError('fetching district companies failed', err);
    error.value = true;
  } finally {
    if (id === requestId) {
      loading.value = false;
      loadingMore.value = false;
    }
  }
}

const debouncedLoad = useDebounceFn(() => load(1), 300);
watch(search, () => debouncedLoad());
watch(
  () => props.districtId,
  () => {
    search.value = '';
    load(1);
  },
  { immediate: true },
);
</script>

<template>
  <section>
    <ContentCardHeader
      size="md"
      heading-level="h3"
      :title="`${$t('company', 2)} (${count})`"
      :description="$t('districts.companies_description')"
    />

    <div v-if="count > 0" class="relative mt-4">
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
            <ButtonIcon icon="retry" variant="secondary" @click="load(1)">
              {{ $t('retry') }}
            </ButtonIcon>
          </EmptyContent>
        </Empty>
      </CardContent>
    </Card>

    <p v-else-if="!companies.length" class="text-muted-foreground mt-4 text-sm">
      {{
        search.trim()
          ? $t('no_entity_found', { entityKey: 'company' }, 2)
          : $t('districts.no_companies')
      }}
    </p>

    <template v-else>
      <ul class="mt-4 space-y-2">
        <li
          v-for="company in companies"
          :key="company._id"
          class="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm"
        >
          <NuxtLink
            :to="entityEditUrl('company', company._id)"
            class="link-text min-w-0 flex-1 truncate"
          >
            {{ company.name }}
          </NuxtLink>
          <span
            v-if="company.externalId"
            class="text-muted-foreground shrink-0 text-xs"
          >
            {{ company.externalId }}
          </span>
          <StatusBadge v-if="!company.active" :status="false" />
        </li>
      </ul>
      <Button
        v-if="hasNextPage"
        variant="secondary"
        size="sm"
        class="mt-3"
        :loading="loadingMore"
        @click="load(page + 1)"
      >
        {{ $t('show_more') }}
      </Button>
    </template>
  </section>
</template>
