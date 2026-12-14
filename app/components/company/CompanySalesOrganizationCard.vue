<script setup lang="ts">
import type { SalesOrganization } from '#shared/types';
import { entityEditUrl } from '#shared/utils/entities';

const props = defineProps<{
  organization: SalesOrganization;
  /** `null` when the count couldn't be read: the reps sentence is left out. */
  salesRepCount: number | null;
}>();

const { t } = useI18n();

const href = computed(() =>
  entityEditUrl('sales_organisation', props.organization._id),
);

const reach = computed(() => {
  const repCount = props.salesRepCount;
  const districtCount = props.organization.districts?.length ?? 0;
  const companyCount = props.organization.accounts?.length ?? 0;
  if (repCount === 0 && !districtCount && !companyCount) {
    return t('customers.sells_for_us_empty');
  }
  const grants = [
    districtCount &&
      t(
        'nr_of_entity',
        { entityKey: 'district', count: districtCount },
        districtCount,
      ),
    companyCount &&
      t(
        'nr_of_entity',
        { entityKey: 'company', count: companyCount },
        companyCount,
      ),
  ].filter(Boolean);
  const sentences = [
    repCount !== null &&
      t('customers.sells_for_us_reps', { count: repCount }, repCount),
    grants.length
      ? t('customers.sells_to', { grants: grants.join(` ${t('and')} `) })
      : t('customers.sells_to_nothing'),
  ];
  return sentences.filter(Boolean).join(' ');
});
</script>

<template>
  <ContentEditCard
    :create-mode="false"
    :title="$t('customers.sells_for_us')"
    :description="$t('customers.sells_for_us_description')"
  >
    <template #header-action>
      <Button variant="secondary" as-child>
        <NuxtLink :to="href">
          {{ $t('open_entity', { entityKey: 'sales_organisation' }) }}
        </NuxtLink>
      </Button>
    </template>
    <div class="space-y-1.5">
      <div class="flex flex-wrap items-center gap-2">
        <NuxtLink :to="href" class="external-link-text text-sm font-medium">
          {{ organization.name }}
        </NuxtLink>
        <SalesOrganizationTypeBadge :type="organization.type" />
        <StatusBadge v-if="!organization.active" :status="false" />
      </div>
      <p class="text-muted-foreground text-sm">{{ reach }}</p>
    </div>
  </ContentEditCard>
</template>
