<script setup lang="ts">
import type { PickListOption } from '#shared/types';

const props = defineProps<{
  options: PickListOption[];
  /** What the options are; the default texts are built from it. */
  entityKey: string;
  /** The row that picks every option, "All {entity}" by default. */
  allLabel?: string;
  /** Shown instead of the list when it has no options. */
  emptyText?: string;
  /** Shown instead of the list when every option is locked. Without it they're listed. */
  allLockedText?: string;
  loading?: boolean;
  error?: boolean;
}>();
/** The picked options' values. Locked options are never added. */
const model = defineModel<string[]>({ default: () => [] });
const emit = defineEmits<{ retry: [] }>();

const { t } = useI18n();

const search = ref('');
const term = computed(() => search.value.trim().toLowerCase());
const shown = computed(() =>
  term.value
    ? props.options.filter((option) =>
        [option.label, option.description].some((text) =>
          text?.toLowerCase().includes(term.value),
        ),
      )
    : props.options,
);

const picked = computed(() => new Set(model.value));
// Only what the search shows, so nothing out of sight is picked or dropped.
const pickable = computed(() =>
  shown.value.filter((option) => !option.locked).map((option) => option.value),
);
const allState = computed<boolean | 'indeterminate'>(() => {
  const count = pickable.value.filter((value) =>
    picked.value.has(value),
  ).length;
  if (!count) return false;
  return count === pickable.value.length || 'indeterminate';
});

const toggle = (values: string[], on: boolean) => {
  const next = new Set(model.value);
  values.forEach((value) => (on ? next.add(value) : next.delete(value)));
  model.value = [...next];
};

const nothingToPick = computed(() => {
  if (!props.options.length) {
    return props.emptyText ?? t('no_entity', { entityKey: props.entityKey }, 2);
  }
  return props.options.every((option) => option.locked)
    ? props.allLockedText
    : undefined;
});
</script>

<template>
  <div v-if="loading" class="space-y-1 rounded-lg border px-3 py-2">
    <div v-for="i in 3" :key="i" class="flex items-center gap-3 py-2">
      <Skeleton class="size-5 rounded-md" />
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
    <span class="text-destructive">
      {{ $t('failed_to_fetch_entity', { entityKey }, 2) }}
    </span>
    <ButtonIcon
      icon="retry"
      variant="secondary"
      size="sm"
      @click="emit('retry')"
    >
      {{ $t('retry') }}
    </ButtonIcon>
  </div>
  <p v-else-if="nothingToPick" class="text-muted-foreground text-sm">
    {{ nothingToPick }}
  </p>
  <div v-else class="overflow-hidden rounded-lg border">
    <div class="relative border-b px-3 py-2">
      <Input
        size="md"
        class="w-full pl-8"
        :input-class="search ? 'pr-8' : ''"
        :placeholder="$t('search_entity', { entityKey }, 2)"
        :aria-label="$t('search_entity', { entityKey }, 2)"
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
    <label
      :class="
        cn(
          'flex items-center gap-3 border-b px-3 py-2.5',
          pickable.length && 'hover:bg-muted/50 cursor-pointer',
        )
      "
      data-test="pick-list-all"
    >
      <Checkbox
        :model-value="allState"
        :disabled="!pickable.length"
        @update:model-value="toggle(pickable, allState !== true)"
      />
      <span class="min-w-0 flex-1 truncate text-sm font-medium">
        {{
          term
            ? $t('all_matching_search')
            : (allLabel ?? $t('all_entity', { entityKey }, 2))
        }}
      </span>
      <span class="text-muted-foreground text-xs tabular-nums">
        {{ pickable.length }}
      </span>
    </label>
    <div class="max-h-60 divide-y overflow-y-auto">
      <p v-if="!shown.length" class="text-muted-foreground px-3 py-3 text-sm">
        {{ $t('no_entity_found', { entityKey }, 2) }}
      </p>
      <label
        v-for="option in shown"
        :key="option.value"
        :class="
          cn(
            'flex items-center gap-3 px-3 py-2.5',
            !option.locked && 'hover:bg-muted/50 cursor-pointer',
          )
        "
        data-test="pick-list-option"
      >
        <Checkbox
          :model-value="option.locked || picked.has(option.value)"
          :disabled="option.locked"
          @update:model-value="toggle([option.value], !!$event)"
        />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm">{{ option.label }}</span>
          <span
            v-if="option.description"
            class="text-muted-foreground block truncate text-xs"
          >
            {{ option.description }}
          </span>
        </span>
        <Badge v-if="option.note" variant="secondary" size="sm">
          {{ option.note }}
        </Badge>
      </label>
    </div>
  </div>
</template>
