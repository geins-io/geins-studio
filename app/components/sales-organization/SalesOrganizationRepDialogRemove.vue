<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    /** The rep's name as the list shows it. */
    name: string;
    /** Whether the rep has a storefront login, which removing may delete. */
    storefront?: boolean;
  }>(),
  { storefront: true },
);
const open = defineModel<boolean>('open', { default: false });
const emit = defineEmits<{ confirm: [] }>();
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {{ $t('sales_organisations.remove_rep_title', { name: props.name }) }}
        </AlertDialogTitle>
        <AlertDialogDescription class="space-y-2">
          <span class="block">
            {{
              $t('sales_organisations.remove_rep_description', {
                name: props.name,
              })
            }}
          </span>
          <span v-if="props.storefront" class="block">
            {{ $t('sales_organisations.remove_rep_login') }}
          </span>
          <span class="block">
            {{ $t('sales_organisations.remove_rep_deactivate') }}
          </span>
          <span class="block">
            {{ $t('sales_organisations.remove_rep_on_save') }}
          </span>
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{{ $t('cancel') }}</AlertDialogCancel>
        <Button variant="destructive" @click.prevent.stop="emit('confirm')">
          {{ $t('remove') }}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
