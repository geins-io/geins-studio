<script setup lang="ts" generic="T extends EntityBaseWithName">
import {
  useFilter,
  type AcceptableValue,
  type ListboxItemSelectEvent,
  ComboboxPortal,
} from 'reka-ui';
import { keepLockedTags } from '#shared/utils/locked-tags';

const { t } = useI18n();

const props = withDefaults(
  defineProps<{
    dataSet?: T[];
    entityKey?: string;
    placeholder?: string;
    allowCustomTags?: boolean;
    disableTeleport?: boolean;
    /** Restrict to a single selection: caps at one tag and hides the
     * search input (and its "Add …" placeholder) once one is selected. */
    singleSelect?: boolean;
    /** Optional per-chip class by id (e.g. mark a partial bulk selection). */
    itemClass?: (id: string) => string | undefined;
    /** Tags the user can't remove (e.g. maintained by an import): shown with a lock, no delete. */
    lockedIds?: string[];
    disabled?: boolean;
  }>(),
  {
    allowCustomTags: false,
    disableTeleport: false,
    singleSelect: false,
    disabled: false,
  },
);
const dataSet = toRef(props, 'dataSet');
const model = defineModel<string[]>({
  default: () => [],
});
const tags = computed({
  get: () => model.value,
  set: (next: string[]) => {
    model.value = keepLockedTags(model.value, next, props.lockedIds);
  },
});
const open = ref(false);
const searchTerm = ref('');

const placeholder = computed(() => {
  if (props.placeholder) {
    return props.placeholder;
  }
  if (props.entityKey) {
    return (
      t(
        'add_entity',
        {
          entityKey: props.entityKey,
        },
        props.singleSelect ? 1 : 2,
      ) + '...'
    );
  }
  return '';
});

// In single-select mode the input disappears once a tag is selected.
const isFull = computed(() => props.singleSelect && model.value.length >= 1);

const { contains } = useFilter({ sensitivity: 'base' });
const filteredData = computed(() => {
  const options = dataSet.value?.filter((i) => !model.value.includes(i._id));
  const returnVal = searchTerm.value
    ? options?.filter((option) =>
        contains(option.displayName || option.name || '', searchTerm.value),
      )
    : options;
  return returnVal;
});

const showAddNewOption = computed(() => {
  return (
    props.allowCustomTags && searchTerm.value && !filteredData.value?.length
  );
});

const handleSelect = (event: ListboxItemSelectEvent<AcceptableValue>) => {
  if (typeof event.detail.value === 'string') {
    searchTerm.value = '';
    model.value = [...model.value, event.detail.value];
    open.value = false;
  }
};

const handleAddNewOption = () => {
  if (searchTerm.value) {
    model.value = [...model.value, searchTerm.value];
    searchTerm.value = '';
    open.value = false;
  }
};

// Workaround for reka-ui v2.8.0 bug #2428 with open-on-focus
// Use click to open instead, which doesn't have the infinite loop issue
const handleInputClick = () => {
  if (!open.value && !props.disabled) {
    open.value = true;
  }
};

// Close dropdown on Tab to allow navigating away from the field
const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key === 'Tab') {
    open.value = false;
  }
};

const getName = (id: AcceptableValue): string => {
  return dataSet.value
    ? getEntityNameById(String(id), dataSet.value) || ''
    : '';
};

const getItemFromDataSet = (id: string): T | undefined => {
  return dataSet.value?.find((item) => item._id === id);
};

const isLocked = (id: string) => !!props.lockedIds?.includes(id);
</script>
<template>
  <Combobox
    v-model="tags"
    v-model:open="open"
    :ignore-filter="true"
    :disabled="disabled"
    class="relative"
  >
    <ComboboxAnchor as-child>
      <TagsInput
        v-model="tags"
        :max="singleSelect ? 1 : undefined"
        :disabled="disabled"
        :class="
          cn('w-full gap-2 px-2', {
            'border-primary border': open,
            'cursor-not-allowed opacity-50': disabled,
          })
        "
        :display-value="getName"
      >
        <div class="flex flex-wrap items-center gap-2">
          <!-- No `disabled` for locked chips: it skews reka's removal index (see keepLockedTags). -->
          <TagsInputItem
            v-for="id in model"
            :key="id"
            :value="id"
            :class="[{ 'pl-1.5': $slots.tag }, props.itemClass?.(id)]"
          >
            <slot name="tag" :item="getItemFromDataSet(id)">
              <TagsInputItemText />
            </slot>
            <LucideLock
              v-if="isLocked(id)"
              class="text-muted-foreground mr-1.5 size-3.5"
            />
            <TagsInputItemDelete v-else />
          </TagsInputItem>
        </div>

        <ComboboxInput v-if="!isFull" v-model="searchTerm" as-child>
          <TagsInputInput
            :placeholder="placeholder"
            class="h-auto w-full min-w-50 border-none p-0 focus-visible:ring-0"
            @click="handleInputClick"
            @keydown="handleKeyDown"
            @keydown.enter.prevent
          />
        </ComboboxInput>
      </TagsInput>
    </ComboboxAnchor>
    <ComboboxPortal to="body" :disabled="disableTeleport">
      <ComboboxList
        :position="disableTeleport ? 'inline' : 'popper'"
        :class="
          disableTeleport
            ? 'absolute z-10 mt-1 w-full'
            : 'w-(--reka-popper-anchor-width)'
        "
      >
        <ComboboxEmpty v-if="allowCustomTags">
          {{ $t('add_entity_by_typing', { entityKey }, 2) }}
        </ComboboxEmpty>
        <ComboboxEmpty v-else>
          {{ $t('no_entity', { entityKey }, 2) }}
        </ComboboxEmpty>
        <ComboboxGroup>
          <ComboboxItem
            v-for="item in filteredData"
            :key="item._id"
            :value="item._id"
            @select.prevent="handleSelect"
          >
            <slot name="item" :item="item">
              {{ item.displayName || item.name }}
            </slot>
          </ComboboxItem>
        </ComboboxGroup>
        <ComboboxItem
          v-if="showAddNewOption"
          :value="searchTerm"
          class="flex items-center justify-start"
          @select.prevent="handleAddNewOption"
        >
          <span class="text-muted-foreground text-xs">
            {{ $t('add_entity', { entityKey }) }}:
          </span>
          {{ searchTerm }}
        </ComboboxItem>
      </ComboboxList>
    </ComboboxPortal>
  </Combobox>
</template>
