<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    name: string;
    /** The default team: the next oldest active internal team takes over. */
    isDefault?: boolean;
    loading?: boolean;
  }>(),
  { isDefault: false, loading: false },
);
const open = defineModel<boolean>('open', { default: false });
const emit = defineEmits<{ confirm: [] }>();
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {{ $t('sales_organisations.deactivate_title', { name: props.name }) }}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {{ $t('sales_organisations.deactivate_description') }}
          <template v-if="props.isDefault">
            {{ $t('sales_organisations.deactivate_default_description') }}
          </template>
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{{ $t('cancel') }}</AlertDialogCancel>
        <Button :loading="props.loading" @click.prevent.stop="emit('confirm')">
          {{ $t('deactivate_entity', { entityKey: 'sales_organisation' }) }}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
