<script setup lang="ts">
import type { SchemaFormFieldOption } from '#shared/types';
import type { HTMLAttributes } from 'vue';

const props = withDefaults(
  defineProps<{
    options: SchemaFormFieldOption[];
    modelValue?: string;
    /** Cards per row. */
    columns?: 1 | 2;
    class?: HTMLAttributes['class'];
  }>(),
  { modelValue: undefined, columns: 2, class: undefined },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const slots = defineSlots<{
  /** Drawn under an option's card while it's picked, outside its button. */
  after?: (props: { option: SchemaFormFieldOption }) => unknown;
}>();
</script>

<template>
  <div
    :class="
      cn(
        'grid gap-6',
        props.columns === 1 ? 'grid-cols-1' : 'grid-cols-2',
        props.class,
      )
    "
  >
    <div
      v-for="option in props.options"
      :key="option.value"
      :class="
        slots.after && modelValue === option.value
          ? 'flex min-w-0 flex-col gap-3'
          : 'contents'
      "
    >
      <button
        type="button"
        :class="[
          'flex flex-col gap-2 rounded-lg border p-5 text-left transition-colors',
          modelValue === option.value
            ? 'border-positive bg-primary/3'
            : 'border-border hover:border-muted-foreground/50',
        ]"
        @click="emit('update:modelValue', option.value)"
      >
        <ContentCardHeader
          :title="option.label"
          :description="option.description"
          :icon="option.type === 'color' ? undefined : option.icon"
          :media-variant="option.type === 'color' ? 'image' : 'icon'"
          size="sm"
        >
          <template v-if="option.type === 'color'" #icon>
            <div
              class="size-7.5 rounded border"
              :style="{ backgroundColor: option.value }"
            />
          </template>
        </ContentCardHeader>
      </button>
      <slot v-if="modelValue === option.value" name="after" :option="option" />
    </div>
  </div>
</template>
