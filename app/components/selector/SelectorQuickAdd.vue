<script setup lang="ts" generic="T extends SelectorEntity">
const props = defineProps<{
  entities: T[];
  selection: string[];
  entityKey: string;
  showImage?: boolean;
  showId?: boolean;
}>();

const focused = ref(false);
const input = ref(null);
const emit = defineEmits<{
  (e: 'add' | 'remove', payload: string): void;
}>();

const addItem = (id: string) => {
  emit('add', id);
  focused.value = false;
};
const removeItem = (id: string) => {
  emit('remove', id);
  focused.value = false;
};

const handleFocused = async () => {
  focused.value = true;
};
const handleOutsideClick = () => {
  focused.value = false;
};

const { handleImageError } = useGeinsImage();
const isSelected = (id: string) => {
  return props.selection.includes(id);
};

const handleClick = (id: string) => {
  if (isSelected(id)) {
    removeItem(id);
  } else {
    addItem(id);
  }
};
</script>
<template>
  <div v-click-outside="handleOutsideClick" class="w-full">
    <Command
      :class="cn(focused ? 'border-primary' : '', 'relative overflow-visible')"
    >
      <CommandInput
        ref="input"
        :placeholder="$t('quick_add_entity', { entityKey }, 2)"
        @focus="handleFocused"
      />
      <Popover :open="focused">
        <PopoverAnchor />
        <!-- Beside a card title the field is narrow; its rows get more room. -->
        <PopoverContent
          align="end"
          class="w-(--reka-popper-anchor-width) rounded-lg p-0 sm:min-w-128"
          @open-auto-focus.prevent
        >
          <CommandList
            :class="
              cn('quick-search-results bg-card overflow-x-hidden rounded-lg')
            "
          >
            <CommandEmpty>
              {{ $t('no_entity_found', { entityKey }, 2) }}
            </CommandEmpty>
            <CommandGroup :heading="$t(entityKey, 2)" class="text-left">
              <CommandItem
                v-for="entity in entities"
                :key="entity._id"
                :value="entity._id + ' ' + entity.name"
                class="data-highlighted:bg-card border-0 px-1 py-0.5"
              >
                <Button
                  class="flex h-auto w-full items-center gap-2 border-0 p-1 px-2 text-xs duration-75 sm:px-2"
                  variant="ghost"
                  @click="handleClick(entity._id)"
                >
                  <img
                    v-if="showImage && (entity.image || entity.thumbnail)"
                    :src="entity.image || entity.thumbnail"
                    alt="entity image"
                    class="size-6 shrink-0 rounded-lg"
                    @error="handleImageError"
                  />
                  <strong v-if="showId">{{ entity._id }}</strong>
                  <span class="truncate">{{ entity.name }}</span>
                  <!-- Searchable too: the filter matches the item's text. -->
                  <span
                    v-if="$slots.meta"
                    class="text-muted-foreground ml-auto min-w-0 truncate"
                  >
                    <slot name="meta" :entity="entity" />
                  </span>
                  <span
                    v-if="isSelected(entity._id)"
                    :class="cn('shrink-0 py-1 pl-1', !$slots.meta && 'ml-auto')"
                  >
                    <LucideCircleCheck class="text-positive size-4" />
                  </span>
                  <span
                    v-else
                    :class="cn('shrink-0 py-1 pl-1', !$slots.meta && 'ml-auto')"
                  >
                    <LucideCirclePlus class="size-4" />
                  </span>
                </Button>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </PopoverContent>
      </Popover>
    </Command>
  </div>
</template>
