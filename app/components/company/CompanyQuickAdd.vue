<script setup lang="ts">
import type { CustomerCompanyOption } from '#shared/types';
import {
  companyOptionMarking,
  companyOptionMeta,
} from '#shared/utils/company-options';

/**
 * Quick add over companies, for every picker that places or grants them. Each
 * row reads "{name}" with "{customer number} · {district}", and a company that
 * is a sales organisation carries that organisation's name. Load the companies
 * with `useCompanyOptions`.
 */
defineProps<{
  companies: CustomerCompanyOption[];
  /** The picked company ids: checked, and picking one again removes it. */
  selection: string[];
}>();

const emit = defineEmits<{ add: [id: string]; remove: [id: string] }>();

const { t } = useI18n();
const noDistrict = computed(() => t('no_entity', { entityKey: 'district' }));
const organizationFallback = computed(() => t('sales_organisation'));
</script>

<template>
  <SelectorQuickAdd
    :entities="companies"
    :selection="selection"
    entity-key="company"
    :show-image="false"
    @add="emit('add', $event)"
    @remove="emit('remove', $event)"
  >
    <!-- The quick add searches each row's text, so this makes the customer number searchable. -->
    <template #meta="{ entity }">
      <Badge
        v-if="entity.salesOrganizationId"
        variant="secondary"
        size="sm"
        class="mr-1.5 gap-1 align-middle"
        data-test="company-option-organization"
      >
        <LucideBuilding2
          class="size-3"
          role="img"
          :aria-label="organizationFallback"
        />
        {{ companyOptionMarking(entity, organizationFallback) }}
      </Badge>
      {{ companyOptionMeta(entity, noDistrict) }}
    </template>
  </SelectorQuickAdd>
</template>
