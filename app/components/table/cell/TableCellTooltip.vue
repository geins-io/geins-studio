<script setup lang="ts">
import type { Tooltip } from '#shared/types';
const _props = defineProps<Tooltip>();
</script>
<template>
  <div>
    <ContentTextTooltip v-if="!disabled" :names="contentValue">
      {{ displayValue }}
    </ContentTextTooltip>
    <span v-else class="text-muted-foreground">
      {{ displayValue }}
    </span>
  </div>
</template>
