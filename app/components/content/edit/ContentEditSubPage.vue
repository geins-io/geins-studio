<script setup lang="ts">
// ContentEditMain reads `data-sub-page` to line the summary toggle up with the
// first card under the back link.
defineProps<{
  /** Whether it's the one on screen. A closed one stays mounted, only hidden. */
  open: boolean;
  /** The back link's text, naming the list it returns to. */
  backLabel: string;
}>();

const emit = defineEmits<{ back: [] }>();
</script>

<template>
  <div
    v-show="open"
    :data-sub-page="open ? 'open' : 'closed'"
    class="flex flex-col gap-4"
  >
    <ButtonIcon
      icon="ArrowLeft"
      variant="link"
      class="self-start no-underline"
      @click="emit('back')"
    >
      {{ backLabel }}
    </ButtonIcon>
    <slot />
  </div>
</template>
