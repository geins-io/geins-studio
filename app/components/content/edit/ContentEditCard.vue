<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    step?: number;
    currentStep?: number;
    totalSteps?: number;
    title?: string;
    createMode?: boolean;
    description?: string;
    stepValid?: boolean;
    collapsible?: boolean;
    defaultOpen?: boolean;
  }>(),
  {
    step: 1,
    currentStep: 1,
    totalSteps: 1,
    createMode: false,
    title: '',
    description: '',
    stepValid: true,
    collapsible: false,
    defaultOpen: true,
  },
);

const emit = defineEmits(['previous', 'next']);

const stepTitle = computed(() => {
  return props.createMode ? `${props.step}. ${props.title}` : props.title;
});

const open = props.createMode
  ? props.step === props.currentStep
  : props.defaultOpen;
const isOpen = ref(open);

if (props.createMode) {
  watch(
    () => props.currentStep,
    (value) => {
      isOpen.value = props.step === value;
    },
  );
}

const firstStep = computed(() => {
  return props.step === 1;
});
const lastStep = computed(() => {
  return props.step === props.totalSteps;
});
const futureStep = computed(() => {
  return props.createMode && props.step > props.currentStep;
});
const isCurrentStep = computed(() => {
  return props.createMode && props.step === props.currentStep;
});

// A finished step keeps its Next in the form, disabled. As a submit button it
// would come first and block Enter for the steps after it.
const nextType = computed(() => (isCurrentStep.value ? 'submit' : 'button'));

const changeStep = (direction: 'previous' | 'next') => {
  emit(direction);
};

const slots = useSlots();
const hasCreateView = computed(() => !!slots.create);
</script>

<template>
  <Card>
    <Collapsible v-model:open="isOpen" :unmount-on-hide="false">
      <CollapsibleTrigger
        :class="
          cn(
            `flex w-full items-center justify-between p-4 @2xl:p-6`,
            `${futureStep && createMode ? 'pointer-events-none opacity-50' : ''}`,
            (futureStep || (!createMode && !collapsible)) && 'cursor-default',
            !createMode && 'gap-2 max-sm:flex-col max-sm:items-start',
          )
        "
        :disabled="futureStep || (!createMode && !collapsible)"
      >
        <ContentCardHeader
          :title="stepTitle"
          :description="description"
          class="max-w-[650px]"
        />

        <div class="flex shrink-0 items-center gap-2">
          <div v-if="collapsible" @click.stop>
            <slot name="header-action" />
          </div>
          <slot v-else name="header-action" />
          <LucideChevronDown
            v-if="createMode"
            :class="
              cn(`size-6 transition-transform ${isOpen ? 'rotate-180' : ''}`)
            "
          />
        </div>
      </CollapsibleTrigger>
      <!-- Without content the card is just its header, with no empty padded body. -->
      <CollapsibleContent v-if="createMode || $slots.default || $slots.create">
        <div
          :class="
            cn(
              'space-y-8 p-4 pt-0 @2xl:p-6',
              `${createMode ? '' : 'pb-4 @2xl:pt-0 @2xl:pb-9'}`,
            )
          "
        >
          <slot v-if="hasCreateView && createMode" name="create" />
          <slot v-else />
          <div
            v-if="createMode && (!firstStep || !lastStep)"
            class="flex items-center justify-between border-t border-dashed pt-6"
          >
            <Button
              v-if="!firstStep"
              class="mr-auto"
              variant="secondary"
              :disabled="!isCurrentStep"
              @click="changeStep('previous')"
            >
              {{ $t('previous') }}
            </Button>
            <Button
              v-if="!lastStep"
              :type="nextType"
              class="ml-auto"
              :disabled="!isCurrentStep"
              @click="changeStep('next')"
            >
              {{ $t('next') }}
            </Button>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  </Card>
</template>
