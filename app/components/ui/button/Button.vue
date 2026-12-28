<script setup lang="ts">
import { Primitive, type PrimitiveProps } from 'reka-ui';
import { cn } from '@/utils/index';
import { type ButtonVariants, buttonVariants } from '.';
import type { HTMLAttributes } from 'vue';

interface Props extends PrimitiveProps {
  variant?: ButtonVariants['variant'];
  size?: ButtonVariants['size'];
  class?: HTMLAttributes['class'];
  loading?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
}

const props = withDefaults(defineProps<Props>(), {
  as: 'button',
  // Without a type a button submits, so Enter in any field of the surrounding
  // form would press the first one, hidden or not.
  type: 'button',
});

const nativeType = computed(() =>
  props.as === 'button' && !props.asChild ? props.type : undefined,
);
</script>

<template>
  <Primitive
    data-slot="button"
    :type="nativeType"
    :disabled="loading || disabled"
    :as="as"
    :as-child="asChild"
    :class="cn(buttonVariants({ variant, size }), props.class)"
  >
    <LucideLoaderCircle v-if="loading" class="mr-2 size-4 animate-spin" />
    <slot />
  </Primitive>
</template>
