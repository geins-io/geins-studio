<script setup lang="ts">
import type { SalesOrganizationType } from '#shared/types';
import type { BadgeVariants } from '@/components/ui/badge';

const props = defineProps<{
  type: SalesOrganizationType;
}>();

const VARIANTS: Record<SalesOrganizationType, BadgeVariants['variant']> = {
  internal: 'info',
  external: 'purple',
};
</script>

<template>
  <Badge :variant="VARIANTS[props.type] ?? 'neutral'">
    {{ $t(`sales_organisations.type_${props.type}`) }}
  </Badge>
</template>
