<script setup lang="ts">
import type { SalesDistrictHolders, SalesDistrictSummary } from '#shared/types';
import { ENTITIES } from '#shared/utils/entities';
import {
  formatSalesSource,
  type SalesDistrictDeleteBlock,
} from '#shared/utils/sales-district';

/**
 * Delete dialog for a district, opened by `useSalesDistrictDelete` once it
 * knows which one fits: a refusal that explains why (no confirm), or a
 * confirm naming who loses the district. Only the confirm button is red.
 */
const props = defineProps<{
  district?: SalesDistrictSummary;
  block: SalesDistrictDeleteBlock | null;
  holders?: SalesDistrictHolders;
  loading: boolean;
}>();

const open = defineModel<boolean>('open', { default: false });

const emit = defineEmits<{
  confirm: [];
}>();

const { t, locale } = useI18n();
const entityKey = ENTITIES.district.key;

const name = computed(() => props.district?.name ?? '');

const blockedDescription = computed(() => {
  const count = props.district?.accountCount ?? 0;
  switch (props.block) {
    case 'read_only':
      return t('districts.delete_blocked_read_only', {
        name: name.value,
        source: formatSalesSource(props.district?.source ?? ''),
      });
    case 'has_companies':
      return t(
        'districts.delete_blocked_companies',
        {
          name: name.value,
          companies: t('nr_of_entity', { count, entityKey: 'company' }, count),
        },
        count,
      );
    default:
      return t('districts.delete_blocked_read_only_grant', {
        name: name.value,
      });
  }
});

// "2 sales organisations and 1 sales rep" — only the non-zero parts.
const confirmDescription = computed(() => {
  const parts = [
    {
      count: props.holders?.organizations.length ?? 0,
      key: 'sales_organisation',
    },
    { count: props.holders?.reps.length ?? 0, key: 'sales_rep' },
  ]
    .filter((part) => part.count > 0)
    .map((part) =>
      t('nr_of_entity', { count: part.count, entityKey: part.key }, part.count),
    );
  const deleted = t('districts.delete_confirm', { name: name.value });
  if (!parts.length) return deleted;
  const holders = new Intl.ListFormat(locale.value, {
    type: 'conjunction',
  }).format(parts);
  return `${deleted} ${t('districts.delete_confirm_holders', { holders })}`;
});
</script>

<template>
  <AlertDialog v-if="block" v-model:open="open">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {{ $t('cant_delete_entity', { entityKey }) }}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {{ blockedDescription }}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{{ $t('close') }}</AlertDialogCancel>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
  <DialogDelete
    v-else
    v-model:open="open"
    :entity-key="entityKey"
    :loading="loading"
    :title="$t('delete_entity', { entityKey })"
    :description="confirmDescription"
    :confirm-label="$t('delete')"
    @confirm="emit('confirm')"
  />
</template>
