<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import { useDebounceFn } from '@vueuse/core';
import { VisuallyHidden } from 'reka-ui';
import { useForm } from 'vee-validate';
import { NEW_ADDRESS_ID } from '#shared/utils/company-address';

const props = defineProps<{
  address: AddressUpdate;
}>();
const emit = defineEmits<{
  (event: 'save', address: AddressUpdate): void;
  (event: 'delete', id: string): void;
}>();

const open = ref(false);
const validateOnChange = ref(false);
const loading = ref(false);
const addressHasValues = ref(false);

onMounted(() => {
  addressHasValues.value = !!(props.address.addressLine1 && props.address.zip);
});

watch(open, (value) => {
  if (value) {
    form.setValues({
      ...props.address,
    });
  }
});

const { addressSchema } = useCustomerCompanies();
const formSchema = toTypedSchema(addressSchema);

const form = useForm({
  validationSchema: formSchema,
  initialValues: {
    ...props.address,
  },
});

watch(
  form.values,
  useDebounceFn(async () => {
    if (validateOnChange.value) {
      await form.validate();
    }
  }, 500),
  { deep: true },
);

const autocompleteGroup = computed(() => {
  return props.address.addressType === 'shipping' ? 'shipping' : 'billing';
});
const entityKey = computed(() => {
  return `${autocompleteGroup.value}_address`;
});

const handleSave = async () => {
  const validation = await form.validate();
  if (!validation.valid) {
    validateOnChange.value = true;
    return;
  }
  validateOnChange.value = false;
  const newAddress: AddressUpdate = {
    ...props.address,
    ...form.values,
  };

  emit('save', newAddress);
  open.value = false;
};

const handleDelete = () => {
  const id = props.address._id || NEW_ADDRESS_ID;
  loading.value = true;
  emit('delete', id);
  open.value = false;
  setTimeout(() => {
    loading.value = false;
  }, 1000);
};

const handleCancel = () => {
  open.value = false;
};
</script>
<template>
  <Sheet v-model:open="open">
    <SheetTrigger as-child>
      <slot />
    </SheetTrigger>
    <SheetContent width="medium">
      <SheetHeader>
        <SheetTitle>{{ $t('edit_entity', { entityKey }) }}</SheetTitle>
        <VisuallyHidden>
          <SheetDescription>
            {{ $t('edit_entity', { entityKey }) }}
          </SheetDescription>
        </VisuallyHidden>
      </SheetHeader>
      <SheetBody class="h-full">
        <form @submit.prevent>
          <ContentAddressForm :disable-teleport="true" />
        </form>
        <div
          v-if="autocompleteGroup === 'shipping' && addressHasValues"
          class="mt-8 flex items-center justify-between border-t pt-8"
        >
          <ContentCardHeader
            size="md"
            heading-level="h3"
            :title="
              $t('delete_entity', {
                entityKey,
              })
            "
            :description="$t('dialog.delete_shipping_address_description')"
          />
          <Button
            size="sm"
            variant="destructive"
            :loading="loading"
            @click.stop="handleDelete"
          >
            {{ $t('delete') }}
          </Button>
        </div>
      </SheetBody>
      <SheetFooter>
        <Button variant="outline" @click="handleCancel">
          {{ $t('cancel') }}
        </Button>
        <Button @click.stop="handleSave">
          {{ $t('update_entity', { entityKey }) }}
        </Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
