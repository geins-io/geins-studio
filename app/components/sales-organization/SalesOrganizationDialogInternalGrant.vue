<script setup lang="ts">
/**
 * Asked on Save when districts or companies were added to an internal sales
 * team: every rep in it, and every rep added later, can act for them.
 */
const props = withDefaults(
  defineProps<{
    name: string;
    /** The names of what's being added, districts first. */
    added: string[];
    salesRepCount: number;
    loading?: boolean;
  }>(),
  { loading: false },
);
const open = defineModel<boolean>('open', { default: false });
const emit = defineEmits<{ confirm: [] }>();

const list = computed(() => props.added.join(', '));
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {{ $t('sales_organisations.internal_grant_title') }}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {{
            $t('sales_organisations.internal_grant_description', {
              name: props.name,
            })
          }}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <Feedback type="warning" data-test="internal-grant-warning">
        <template #title>
          {{
            $t(
              'sales_organisations.internal_grant_count',
              { count: props.added.length },
              props.added.length,
            )
          }}
        </template>
        <template #description>
          {{
            props.salesRepCount > 0
              ? $t(
                  'sales_organisations.internal_grant_reach',
                  { name: props.name, list, count: props.salesRepCount },
                  props.salesRepCount,
                )
              : $t('sales_organisations.internal_grant_reach_no_reps', {
                  name: props.name,
                  list,
                })
          }}
        </template>
      </Feedback>
      <AlertDialogFooter>
        <AlertDialogCancel>{{ $t('cancel') }}</AlertDialogCancel>
        <Button
          :loading="props.loading"
          data-test="internal-grant-confirm"
          @click.prevent.stop="emit('confirm')"
        >
          {{ $t('save') }}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
