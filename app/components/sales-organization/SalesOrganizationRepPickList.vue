<script setup lang="ts">
import type { SalesRepPick } from '#shared/types';

const props = defineProps<{
  people: SalesRepPick[];
  /** The row that picks everyone who isn't a rep yet. */
  allLabel: string;
  /** Shown instead of the list when there's nobody in it. */
  emptyText: string;
  /** Shown instead of the list when everyone in it is a rep already. */
  allTakenText: string;
  errorText: string;
  loading?: boolean;
  error?: boolean;
}>();
/** The picked rows' keys. */
const picked = defineModel<string[]>({ default: () => [] });
const emit = defineEmits<{ retry: [] }>();

const search = ref('');

const free = computed(() => props.people.filter((person) => !person.taken));
// The search narrows the list only: "Everyone" still means everyone.
const shown = computed(() => filterSalesRepPicks(props.people, search.value));
const allPicked = computed(
  () =>
    free.value.length > 0 &&
    free.value.every((person) => picked.value.includes(person.key)),
);

const toggle = (key: string, on: boolean) => {
  picked.value = on
    ? [...picked.value, key]
    : picked.value.filter((k) => k !== key);
};
const toggleAll = () => {
  picked.value = allPicked.value ? [] : free.value.map((person) => person.key);
};
</script>

<template>
  <div v-if="loading" class="space-y-1 rounded-lg border px-3 py-2">
    <div v-for="i in 3" :key="i" class="flex items-center gap-3 py-2">
      <Skeleton class="size-4 rounded-sm" />
      <div class="flex flex-col gap-1.5">
        <Skeleton class="h-3.5 w-32" />
        <Skeleton class="h-3 w-44" />
      </div>
    </div>
  </div>
  <div
    v-else-if="error"
    class="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm"
  >
    <span class="text-destructive">{{ errorText }}</span>
    <ButtonIcon
      icon="retry"
      variant="secondary"
      size="sm"
      @click="emit('retry')"
    >
      {{ $t('retry') }}
    </ButtonIcon>
  </div>
  <p v-else-if="!people.length" class="text-muted-foreground text-sm">
    {{ emptyText }}
  </p>
  <p v-else-if="!free.length" class="text-muted-foreground text-sm">
    {{ allTakenText }}
  </p>
  <!-- "Everyone" and the search stay put; only the people scroll. -->
  <div v-else class="overflow-hidden rounded-lg border">
    <label
      class="hover:bg-muted/50 flex cursor-pointer items-center gap-3 border-b px-3 py-2.5"
    >
      <Checkbox :model-value="allPicked" @update:model-value="toggleAll" />
      <span class="flex-1 text-sm font-medium">{{ allLabel }}</span>
      <span class="text-muted-foreground text-xs tabular-nums">
        {{ free.length }}
      </span>
    </label>
    <div class="relative border-b px-3 py-2">
      <Input
        size="md"
        class="w-full pl-8"
        :input-class="search ? 'pr-8' : ''"
        :placeholder="$t('sales_organisations.add_rep_search')"
        :model-value="search"
        @update:model-value="search = String($event)"
      >
        <template v-if="search" #icon>
          <button
            type="button"
            class="text-muted-foreground hover:text-foreground"
            :aria-label="$t('clear_search')"
            @click="search = ''"
          >
            <LucideX class="size-3.5" />
          </button>
        </template>
      </Input>
      <span
        class="absolute inset-y-0 start-3 flex items-center justify-center px-3"
      >
        <LucideSearch class="text-foreground size-4" aria-hidden="true" />
      </span>
    </div>
    <div class="max-h-60 divide-y overflow-y-auto">
      <p v-if="!shown.length" class="text-muted-foreground px-3 py-3 text-sm">
        {{ $t('sales_organisations.add_rep_no_match', { query: search }) }}
      </p>
      <label
        v-for="person in shown"
        :key="person.key"
        :class="
          cn(
            'flex items-center gap-3 px-3 py-2.5',
            !person.taken && 'hover:bg-muted/50 cursor-pointer',
          )
        "
      >
        <Checkbox
          :model-value="person.taken || picked.includes(person.key)"
          :disabled="person.taken"
          @update:model-value="toggle(person.key, !!$event)"
        />
        <span class="min-w-0 flex-1">
          <span v-if="person.name" class="block truncate text-sm">
            {{ person.name }}
          </span>
          <span
            v-if="person.email"
            class="text-muted-foreground block truncate text-xs"
          >
            {{ person.email }}
          </span>
        </span>
        <Badge v-if="person.taken" variant="secondary" size="sm">
          {{ $t('sales_organisations.add_rep_taken') }}
        </Badge>
      </label>
    </div>
  </div>
</template>
