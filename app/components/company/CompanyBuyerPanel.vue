<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import { useDebounceFn } from '@vueuse/core';
import { useForm } from 'vee-validate';
import * as z from 'zod';
import { ENTITIES } from '#shared/utils/entities';
import { useToast } from '@/components/ui/toast/use-toast';

const props = withDefaults(
  defineProps<{
    buyer?: CompanyBuyerUpdate;
    companyId: string;
    companyName: string;
    mode?: 'edit' | 'add';
    priceLists: CustomerPriceList[];
  }>(),
  {
    mode: 'add',
  },
);

const emit = defineEmits<{
  (event: 'added' | 'removed'): void;
}>();

const { t } = useI18n();
const { toast } = useToast();
const { geinsLogError } = useGeinsLog('components/CompanyBuyerPanel.vue');
const { customerApi } = useGeinsRepository();

const entityKey = ENTITIES.buyer.key;

const open = defineModel<boolean>('open');
const loading = ref(false);
const buyerExistsAsCustomer = ref(false);
const existingCustomer = ref<Customer>();
const updateCustomer = ref(false);
const newBuyer = ref<CompanyBuyerCreate>();
const isChecking = ref(false);
const isDeleting = ref(false);
const formValid = ref(false);
const buyer = toRef(props, 'buyer');
const priceLists = toRef(props, 'priceLists');
const buyerActive = computed(() =>
  props.mode === 'edit' ? props.buyer?.active : true,
);
const activeOnOpen = ref(false);

watch(open, (value) => {
  if (value) {
    // resetForm (not setValues) so meta.dirty starts false and tracks real edits.
    // `force` replaces instead of merging, so fields the previous buyer had (or
    // every field, when adding) don't leak into this one.
    form.resetForm(
      {
        values: {
          ...buyer.value,
          email: buyer.value?._id,
          active: buyerActive.value,
        },
      },
      { force: true },
    );
    activeOnOpen.value = buyerActive.value ?? false;
    // Mirror the toggle to whether this buyer actually has price lists —
    // otherwise a stale `true` from a previously-edited buyer leaks over and
    // shows the picker for a buyer with none.
    assignPriceLists.value = (form.values.priceLists?.length ?? 0) > 0;
    captureBaseline();
  } else {
    buyerExistsAsCustomer.value = false;
    existingCustomer.value = undefined;
    updateCustomer.value = false;
    loading.value = false;
    assignPriceLists.value = false;
  }
});

const formSchema = toTypedSchema(
  z.object({
    active: z.boolean().optional(),
    email: z.email({ message: t('form.invalid_email') }),
    phone: z.string().optional(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    restrictToDedicatedPriceLists: z.boolean().optional(),
    priceLists: z.array(z.string()).optional(),
  }),
);

const form = useForm({
  validationSchema: formSchema,
});

// `form.meta.dirty` false-positives on open (undefined fields settling +
// child input mount emits), so derive dirty from a post-settle snapshot.
const { isDirty, captureBaseline } = usePanelDirty(() => form.values);
const saveLabel = computed(() =>
  t(`${props.mode === 'add' ? 'add' : 'update'}_entity`, { entityKey }),
);
const panelTitle = computed(() => t(`${props.mode}_entity`, { entityKey }));

// Check if customer exists without creating a buyer
const checkCustomerExists = async (email: string) => {
  if (!email) return;

  // Skip check if we're in edit mode and email hasn't changed
  if (props.mode === 'edit' && buyer.value?._id === email) {
    buyerExistsAsCustomer.value = false;
    return;
  }

  isChecking.value = true;
  try {
    existingCustomer.value = await customerApi.customer.get(email);
    buyerExistsAsCustomer.value = true;
  } catch (error) {
    const status = getErrorStatus(error);
    if (status === 404) {
      buyerExistsAsCustomer.value = false;
      existingCustomer.value = undefined;
    } else {
      const message = getErrorMessage(error);
      geinsLogError('error checking existing customer:', message);
    }
  } finally {
    isChecking.value = false;
  }
};

watch(
  () => form.values.email,
  useDebounceFn(async (email) => {
    if (!email) return;

    const validation = await form.validate();
    formValid.value = validation.valid;
    if (!formValid.value) return;

    await checkCustomerExists(email);
  }, 500),
);

const saveDisabled = computed(() => {
  if (
    (buyerExistsAsCustomer.value && !updateCustomer.value) ||
    isChecking.value ||
    !formValid.value
  ) {
    return true;
  }
  return false;
});

const handleSuccess = () => {
  open.value = false;
  newBuyer.value = undefined;
  emit('added');
  const feedbackWord = props.mode === 'edit' ? 'updated' : 'added';
  toast({
    title: t(`entity_${feedbackWord}`, { entityKey }),
    variant: 'positive',
  });
};

const buyerId = computed(() => {
  return newBuyer.value?._id || props.buyer?._id || '';
});

const hasPricelistsAssigned = computed(() => {
  return (
    form.values.priceLists !== undefined && form.values.priceLists.length > 0
  );
});
const assignPriceLists = ref(false);

watch(
  hasPricelistsAssigned,
  (newValue) => {
    if (newValue) {
      assignPriceLists.value = true;
    } else if (form.values.restrictToDedicatedPriceLists) {
      // Only clear when actually set — a no-op setFieldValue here (e.g. on open
      // with an unset field) would flip `meta.dirty` and trip the unsaved guard.
      form.setFieldValue('restrictToDedicatedPriceLists', false);
    }
  },
  { immediate: true },
);

const handleSave = async () => {
  const validation = await form.validate();
  if (!validation.valid) {
    return;
  }
  loading.value = true;

  try {
    newBuyer.value = markRaw({
      ...form.values,
      _id: form.values.email || '',
      accountId: props.companyId,
      priceLists: assignPriceLists.value ? form.values.priceLists : [],
      restrictToDedicatedPriceLists: assignPriceLists.value
        ? form.values.restrictToDedicatedPriceLists
        : false,
    });

    const id = props.buyer?._id || newBuyer.value._id;

    if (props.mode === 'edit') {
      // The API reads a sent `active` as the admin's own choice: it clears the
      // "switched off with the company" mark, and the buyer then stays off when
      // the company comes back. Send it only when the toggle changed.
      const { active, ...rest } = newBuyer.value;
      const activeChanged = (active ?? false) !== activeOnOpen.value;
      await customerApi.company
        .id(props.companyId)
        .buyer.update(id, activeChanged ? { ...rest, active } : rest);
    } else if (buyerExistsAsCustomer.value) {
      // Customer exists, so assign and update
      await customerApi.company
        .id(props.companyId)
        .buyer.assign(newBuyer.value._id);
      await customerApi.company
        .id(props.companyId)
        .buyer.update(id, newBuyer.value);
    } else {
      // Create a new buyer
      await customerApi.company
        .id(props.companyId)
        .buyer.create(newBuyer.value);
    }

    handleSuccess();
  } catch (error) {
    geinsLogError('error saving buyer:', getErrorMessage(error));
  } finally {
    loading.value = false;
  }
};

const handleRemoveClick = async () => {
  await removeBuyer();
  toast({
    title: t('entity_removed', { entityKey }),
    variant: 'positive',
  });
  open.value = false;
  emit('removed');
};

const removeBuyer = async (id: string = buyerId.value) => {
  isDeleting.value = true;
  try {
    await customerApi.company.id(props.companyId).buyer.delete(id);
  } catch (error) {
    const message = getErrorMessage(error);
    geinsLogError('error removing buyer:', message);
  } finally {
    isDeleting.value = false;
  }
};

const existingCustomerName = computed(() => {
  // First try to get name from existing customer
  if (existingCustomer.value?.firstName || existingCustomer.value?.lastName) {
    return fullName(existingCustomer.value);
  }

  return existingCustomer.value?._id || 'customer';
});
</script>
<template>
  <PanelEdit
    v-model:open="open"
    :title="panelTitle"
    :entity-key="entityKey"
    :dirty="isDirty"
    :loading="loading"
    :save-disabled="saveDisabled"
    :save-label="saveLabel"
    @save="handleSave"
  >
    <template #trigger>
      <slot />
    </template>
    <form @submit.prevent>
      <FormGridWrap>
        <FormGrid design="1+1">
          <FormField v-slot="{ componentField }" name="firstName">
            <FormItem>
              <FormLabel :optional="true">
                {{ t('person.first_name') }}
              </FormLabel>
              <FormControl>
                <Input
                  v-bind="componentField"
                  type="text"
                  autocomplete="given-name"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          </FormField>
          <FormField v-slot="{ componentField }" name="lastName">
            <FormItem>
              <FormLabel :optional="true">
                {{ t('person.last_name') }}
              </FormLabel>
              <FormControl>
                <Input
                  v-bind="componentField"
                  type="text"
                  autocomplete="family-name"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          </FormField>
        </FormGrid>
        <FormGrid design="1+1">
          <FormField v-slot="{ componentField }" name="email">
            <FormItem>
              <FormLabel>{{ $t('person.email') }}</FormLabel>
              <FormControl>
                <Input
                  v-bind="componentField"
                  type="email"
                  autocomplete="email"
                  :loading="isChecking"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          </FormField>
          <FormField v-slot="{ componentField }" name="phone">
            <FormItem>
              <FormLabel :optional="true">
                {{ $t('person.phone') }}
              </FormLabel>
              <FormControl>
                <Input v-bind="componentField" type="text" autocomplete="tel" />
              </FormControl>
              <FormMessage />
            </FormItem>
          </FormField>
        </FormGrid>
        <FormGrid design="1">
          <FormField v-slot="{ value, handleChange }" name="active">
            <FormItemSwitch
              :label="$t('active')"
              :description="$t('toggle_active_state')"
              :model-value="value"
              @update:model-value="handleChange"
            />
          </FormField>
        </FormGrid>
      </FormGridWrap>
    </form>
    <div class="my-8">
      <ContentCardHeader
        size="md"
        heading-level="h3"
        :title="$t('price_list', 2)"
        class="mb-4"
        :description="$t('customers.buyers_price_list_priority_description')"
      />
      <ContentSwitch
        v-model:checked="assignPriceLists"
        :label="$t('customers.buyers_assign_price_lists_label')"
        :description="$t('customers.buyers_assign_price_lists_description')"
      >
        <FormGridWrap>
          <FormGrid design="1">
            <FormField
              v-slot="{ componentField }"
              name="priceLists"
              class="mb-4"
            >
              <FormItem>
                <FormLabel>{{ $t('price_list', 2) }}</FormLabel>
                <FormControl>
                  <FormInputTagsSearch
                    :model-value="componentField.modelValue"
                    entity-key="price_list"
                    :data-set="priceLists"
                    @update:model-value="componentField['onUpdate:modelValue']"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            </FormField>
            <FormField
              v-slot="{ value, handleChange }"
              name="restrictToDedicatedPriceLists"
            >
              <FormItem>
                <FormLabel>{{ $t('customers.product_access') }}</FormLabel>
                <FormControl>
                  <FormItemSwitch
                    :label="
                      $t('customers.buyers_restrict_to_price_lists_label')
                    "
                    :description="
                      $t('customers.buyers_restrict_to_price_lists_description')
                    "
                    :disabled="!hasPricelistsAssigned"
                    :model-value="value"
                    @update:model-value="handleChange"
                  />
                </FormControl>
              </FormItem>
            </FormField>
          </FormGrid>
        </FormGridWrap>
      </ContentSwitch>
    </div>
    <div class="mt-4 border-t pt-4 sm:mt-8 sm:pt-8">
      <div
        v-if="mode === 'edit'"
        class="mb-8 flex items-center justify-between"
      >
        <ContentCardHeader
          size="md"
          heading-level="h3"
          :title="
            $t('remove_entity', {
              entityKey,
            })
          "
          :description="$t('customers.buyers_remove_description')"
        />
        <Button
          size="sm"
          variant="destructive"
          :loading="isDeleting"
          @click.stop="handleRemoveClick"
        >
          {{ $t('remove') }}
        </Button>
      </div>
      <div v-if="buyerExistsAsCustomer" class="w-full space-y-6">
        <Feedback type="info">
          <template #title>
            {{ $t('customers.buyers_feedback_existing_title') }}
          </template>
          <template #description>
            <i18n-t
              keypath="customers.buyers_feedback_existing_description"
              scope="global"
              tag="span"
            >
              <template #email>
                <span class="font-bold">{{ existingCustomer?._id }}</span>
              </template>
            </i18n-t>
          </template>
          <template #actions>
            <!-- Own card surface: its muted description is too faint on the callout fill. -->
            <ContentSwitch
              v-model:checked="updateCustomer"
              class="bg-card"
              :label="
                $t('customers.buyers_assign_existing', {
                  customerName: existingCustomerName,
                  companyName: companyName,
                })
              "
              :description="$t('customers.buyers_assign_description')"
            />
          </template>
        </Feedback>
      </div>
    </div>
  </PanelEdit>
</template>
