<script setup lang="ts">
import type { SalesOrganizationType } from '#shared/types';

const props = defineProps<{
  type: SalesOrganizationType;
}>();
</script>

<template>
  <Badge :variant="SALES_ORGANIZATION_TYPE_VARIANTS[props.type] ?? 'neutral'">
    {{ $t(`sales_organisations.type_${props.type}`) }}
  </Badge>
</template>
