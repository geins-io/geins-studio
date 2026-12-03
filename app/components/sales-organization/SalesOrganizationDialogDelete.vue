<script setup lang="ts">
import type { SalesOrganizationDeleteCheck } from '#shared/types';

const props = withDefaults(
  defineProps<{
    name: string;
    /** From `salesOrganizationDeleteCheck`. */
    check: SalesOrganizationDeleteCheck;
    salesRepCount?: number;
    loading?: boolean;
  }>(),
  { salesRepCount: 0, loading: false },
);
const open = defineModel<boolean>('open', { default: false });
const emit = defineEmits<{ confirm: []; deactivate: [] }>();

const entityKey = 'sales_organisation';
</script>

<template>
  <DialogDelete
    v-if="!props.check.blocked"
    v-model:open="open"
    :entity-key="entityKey"
    :loading="props.loading"
    :warning-title="
      props.check.lastInternal
        ? $t('sales_organisations.delete_last_internal_title')
        : undefined
    "
    :warning-description="
      $t('sales_organisations.delete_last_internal_description', {
        name: props.name,
      })
    "
    @confirm="emit('confirm')"
  />
  <AlertDialog v-else v-model:open="open">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {{ $t('cant_delete_entity', { entityKey }) }}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {{
            $t(
              props.check.canDeactivate
                ? 'sales_organisations.delete_blocked_sales_reps_deactivate'
                : 'sales_organisations.delete_blocked_sales_reps',
              { name: props.name, count: props.salesRepCount },
              props.salesRepCount,
            )
          }}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{{ $t('close') }}</AlertDialogCancel>
        <Button
          v-if="props.check.canDeactivate"
          @click.prevent.stop="emit('deactivate')"
        >
          {{ $t('deactivate_entity', { entityKey }) }}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
