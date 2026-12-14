<script setup lang="ts">
import type { SalesDistrict } from '#shared/types';
import { NO_DISTRICT, formatSalesSource } from '#shared/utils/sales-district';

/**
 * Properties pane for the companies list's "Set district" bulk action: one
 * district, or no district. Read-only districts show but can't be picked —
 * the API takes no company into them.
 */
defineProps<{
  districts: Pick<SalesDistrict, '_id' | 'name' | 'readOnly' | 'source'>[];
}>();

const value = defineModel<string>();
</script>

<template>
  <RadioGroup v-model="value" class="gap-2" data-test="bulk-district-options">
    <label
      v-for="district in districts"
      :key="district._id"
      :class="
        cn(
          'flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm',
          district.readOnly
            ? 'cursor-not-allowed opacity-60'
            : 'cursor-pointer',
        )
      "
    >
      <RadioGroupItem :value="district._id" :disabled="district.readOnly" />
      <span class="min-w-0 flex-1 truncate">{{ district.name }}</span>
      <span
        v-if="district.readOnly"
        class="text-muted-foreground flex shrink-0 items-center gap-1 text-xs"
      >
        <LucideLock class="size-3.5" aria-hidden="true" />
        {{
          $t('districts.read_only_tooltip', {
            source: formatSalesSource(district.source),
          })
        }}
      </span>
    </label>
    <label
      class="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm"
    >
      <RadioGroupItem :value="NO_DISTRICT" />
      <span class="flex-1">
        {{ $t('no_entity', { entityKey: 'district' }) }}
      </span>
    </label>
  </RadioGroup>
</template>
