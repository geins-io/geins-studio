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
        <AlertDialogDescription as="div" class="space-y-4">
          <p>{{ $t('sales_organisations.remove_rep_description') }}</p>
          <Feedback type="info">
            <template #title>
              <span class="text-base">
                {{ $t('sales_organisations.remove_rep_effects_title') }}
              </span>
            </template>
            <template #description>
              <div class="space-y-3">
                <div>
                  <p class="font-semibold">
                    {{ $t('sales_organisations.remove_rep_history_title') }}
                  </p>
                  <p>{{ $t('sales_organisations.remove_rep_history') }}</p>
                </div>
                <div v-if="props.storefront">
                  <p class="font-semibold">
                    {{ $t('sales_organisations.remove_rep_login_title') }}
                  </p>
                  <p>{{ $t('sales_organisations.remove_rep_login') }}</p>
                </div>
                <div>
                  <p class="font-semibold">
                    {{ $t('sales_organisations.remove_rep_deactivate_title') }}
                  </p>
                  <p>{{ $t('sales_organisations.remove_rep_deactivate') }}</p>
                </div>
              </div>
            </template>
          </Feedback>
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{{ $t('cancel') }}</AlertDialogCancel>
        <Button @click.prevent.stop="emit('confirm')">
          {{ $t('remove') }}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
