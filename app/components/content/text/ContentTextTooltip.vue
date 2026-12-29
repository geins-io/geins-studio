<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    triggerClass?: string;
    /** Names to list instead of the `tooltip` slot: the first 10, then how many more. */
    names?: string[];
    /** The real number, when `names` holds only the first ones. */
    total?: number;
  }>(),
  {
    triggerClass: '',
    names: undefined,
    total: undefined,
  },
);

const list = computed(
  () => props.names && tooltipNames(props.names, props.total),
);
</script>
<template>
  <TooltipProvider :delay-duration="100">
    <Tooltip>
      <TooltipTrigger class="cursor-default">
        <span :class="cn('tooltip-text', props.triggerClass)">
          <slot />
        </span>
      </TooltipTrigger>
      <TooltipContent class="max-w-96">
        <slot name="tooltip">
          <template v-if="list">
            {{ list.text }}
            <span v-if="list.more" class="font-semibold whitespace-nowrap">
              {{ $t('more_count', { count: list.more }) }}
            </span>
          </template>
        </slot>
      </TooltipContent>
    </Tooltip>
  </TooltipProvider>
</template>
