<script setup lang="ts">
import { DataItemDisplayType } from '#shared/types';

const _props = withDefaults(
  defineProps<{
    dataList?: DataItem[];
    label?: string;
  }>(),
  {
    dataList: () => [],
    label: '',
  },
);
</script>
<template>
  <div>
    <Separator class="my-5" :label="label" />
    <ul v-auto-animate class="space-y-3 text-sm">
      <li
        v-for="(item, index) in dataList"
        :key="index"
        class="text-muted-foreground flex items-center justify-between gap-2 text-right text-xs sm:text-sm"
      >
        <span class="text-foreground text-left font-bold">
          {{ item.label }}:
        </span>

        <ContentTextTooltip
          v-if="
            Array.isArray(item.value) &&
            item.displayType === DataItemDisplayType.Array
          "
        >
          {{
            $t(
              'nr_of_entity',
              {
                count: item.count ?? item.value.length,
                entityKey: item.entityKey,
              },
              item.count ?? item.value.length,
            )
          }}
          <template #tooltip>
            {{ item.displayValue }}
          </template>
        </ContentTextTooltip>
        <ContentTextCopy
          v-else-if="item.displayType === DataItemDisplayType.Copy"
          :label="item.label"
          :value="item.value"
        >
          {{ item.displayValue || item.value }}
        </ContentTextCopy>
        <NuxtLink
          v-else-if="item.displayType === DataItemDisplayType.Link && item.href"
          :to="item.href"
          :target="item.target"
          :rel="item.target === '_blank' ? 'noopener noreferrer' : undefined"
          class="external-link-text"
        >
          {{ item.displayValue || item.value }}
          <LucideExternalLink
            v-if="item.target === '_blank'"
            class="ml-0.5 inline-block size-3 align-baseline opacity-60"
          />
        </NuxtLink>
        <TooltipProvider
          v-else-if="
            item.displayType === DataItemDisplayType.Badge && item.tooltip
          "
          :delay-duration="100"
        >
          <Tooltip>
            <TooltipTrigger as-child>
              <Badge
                :variant="item.variant ?? 'neutral'"
                tabindex="0"
                class="cursor-default"
              >
                {{ item.displayValue || item.value }}
              </Badge>
            </TooltipTrigger>
            <TooltipContent class="max-w-96">
              {{ item.tooltip }}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <Badge
          v-else-if="item.displayType === DataItemDisplayType.Badge"
          :variant="item.variant ?? 'neutral'"
        >
          {{ item.displayValue || item.value }}
        </Badge>
        <span v-else>{{ item.value }}</span>
      </li>
    </ul>
  </div>
</template>
