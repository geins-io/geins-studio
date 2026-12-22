<script setup lang="ts" generic="T">
withDefaults(
  defineProps<{
    rowData: T;
    disabled?: boolean;
    /** The button's accessible name; "Remove" when left out. */
    ariaLabel?: string;
  }>(),
  {
    disabled: false,
    ariaLabel: undefined,
  },
);

const _emit = defineEmits({
  delete: (rowData): T => rowData,
});
</script>
<template>
  <div class="flex items-center justify-center">
    <Button
      class="hover:text-negative size-6 p-1 sm:size-7"
      size="xs"
      variant="outline"
      :disabled="disabled"
      :aria-label="ariaLabel ?? $t('remove')"
      @click="$emit('delete', rowData)"
    >
      <LucideX class="size-3.5" aria-hidden="true" />
    </Button>
  </div>
</template>
