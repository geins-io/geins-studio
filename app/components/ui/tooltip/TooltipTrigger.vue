<script setup lang="ts">
import { TooltipTrigger, type TooltipTriggerProps } from 'reka-ui';

const props = defineProps<TooltipTriggerProps>();
</script>

<template>
  <TooltipTrigger
    data-slot="tooltip-trigger"
    :type="asChild || (as && as !== 'button') ? undefined : 'button'"
    v-bind="props"
  >
    <slot />
  </TooltipTrigger>
</template>
