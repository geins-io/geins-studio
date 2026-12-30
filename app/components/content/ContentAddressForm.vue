<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    addressType?: AddressType;
    formInputPrefix?: string;
    disableTeleport?: boolean;
    /** Locks what another system maintains: everything but the contact person. */
    locked?: boolean;
  }>(),
  {
    addressType: undefined,
    formInputPrefix: undefined,
    disableTeleport: false,
    locked: false,
  },
);

const { getCountryNameById } = useAccountStore();

const formPrefix = computed(
  () =>
    `${props.formInputPrefix ? `${props.formInputPrefix}.` : ''}${props.addressType ? `${props.addressType}.` : ''}`,
);
</script>

<template>
  <FormGridWrap>
    <FormGrid design="2+1+1">
      <FormField v-slot="{ componentField }" :name="`${formPrefix}company`">
        <FormItem>
          <FormLabel :optional="true">
            {{ $t('address.company_name') }}
          </FormLabel>
          <FormControl>
            <FormInputLocked v-if="locked" v-bind="componentField" />
            <Input
              v-else
              v-bind="componentField"
              type="text"
              :autocomplete="`${addressType} organization`"
            />
          </FormControl>
          <FormDescription v-if="!locked">
            {{ $t('address.company_name_description') }}
          </FormDescription>
          <FormMessage />
        </FormItem>
      </FormField>
    </FormGrid>
    <FormGrid design="2+1+1">
      <FormField
        v-slot="{ componentField }"
        :name="`${formPrefix}addressLine1`"
      >
        <FormItem>
          <FormLabel>{{ $t('address.addressLine1') }}</FormLabel>
          <FormControl>
            <FormInputLocked v-if="locked" v-bind="componentField" />
            <Input
              v-else
              v-bind="componentField"
              type="text"
              :autocomplete="`${addressType} address-line1`"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      </FormField>
      <FormField v-slot="{ componentField }" :name="`${formPrefix}zip`">
        <FormItem>
          <FormLabel>{{ $t('address.zip') }}</FormLabel>
          <FormControl>
            <FormInputLocked v-if="locked" v-bind="componentField" />
            <Input
              v-else
              v-bind="componentField"
              type="text"
              :autocomplete="`${addressType} postal-code`"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      </FormField>
      <FormField v-slot="{ componentField }" :name="`${formPrefix}city`">
        <FormItem>
          <FormLabel>{{ $t('address.city') }}</FormLabel>
          <FormControl>
            <FormInputLocked v-if="locked" v-bind="componentField" />
            <Input
              v-else
              v-bind="componentField"
              type="text"
              :autocomplete="`${addressType} address-level2`"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      </FormField>
    </FormGrid>
    <FormGrid design="1+1">
      <FormField
        v-slot="{ componentField }"
        :name="`${formPrefix}addressLine2`"
      >
        <FormItem>
          <FormLabel :optional="true">
            {{ $t('address.addressLine2') }}
          </FormLabel>
          <FormControl>
            <FormInputLocked v-if="locked" v-bind="componentField" />
            <Input
              v-else
              v-bind="componentField"
              type="text"
              :autocomplete="`${addressType} address-line2`"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      </FormField>
      <FormField v-slot="{ componentField }" :name="`${formPrefix}country`">
        <FormItem>
          <FormLabel>{{ $t('address.country') }}</FormLabel>
          <FormControl>
            <FormInputLocked
              v-if="locked"
              :model-value="
                componentField.modelValue
                  ? getCountryNameById(componentField.modelValue)
                  : ''
              "
            />
            <FormInputCountrySelect
              v-else
              :model-value="componentField.modelValue"
              :disable-teleport="disableTeleport"
              @update:model-value="componentField['onUpdate:modelValue']"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      </FormField>
    </FormGrid>
    <FormGrid design="1+1">
      <FormField v-slot="{ componentField }" :name="`${formPrefix}region`">
        <FormItem>
          <FormLabel :optional="true">{{ $t('address.region') }}</FormLabel>
          <FormControl>
            <FormInputLocked v-if="locked" v-bind="componentField" />
            <Input
              v-else
              v-bind="componentField"
              type="text"
              :autocomplete="`${addressType} address-level1`"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      </FormField>
    </FormGrid>
  </FormGridWrap>
  <FormGridWrap>
    <!-- Contact Person Section -->
    <ContentCardHeader
      size="md"
      heading-level="h3"
      :title="$t('contact_person')"
      :description="$t('contact_person_description')"
    />

    <FormGrid design="1+1">
      <FormField v-slot="{ componentField }" :name="`${formPrefix}firstName`">
        <FormItem>
          <FormLabel :optional="true">{{ $t('person.first_name') }}</FormLabel>
          <FormControl>
            <Input
              v-bind="componentField"
              type="text"
              :autocomplete="`${addressType} given-name`"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      </FormField>
      <FormField v-slot="{ componentField }" :name="`${formPrefix}lastName`">
        <FormItem>
          <FormLabel :optional="true">{{ $t('person.last_name') }}</FormLabel>
          <FormControl>
            <Input
              v-bind="componentField"
              type="text"
              :autocomplete="`${addressType} family-name`"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      </FormField>
    </FormGrid>
    <FormGrid design="1+1">
      <FormField v-slot="{ componentField }" :name="`${formPrefix}email`">
        <FormItem>
          <FormLabel :optional="true">{{ $t('person.email') }}</FormLabel>
          <FormControl>
            <Input
              v-bind="componentField"
              type="email"
              :autocomplete="`${addressType} email`"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      </FormField>
      <FormField v-slot="{ componentField }" :name="`${formPrefix}phone`">
        <FormItem>
          <FormLabel :optional="true">{{ $t('person.phone') }}</FormLabel>
          <FormControl>
            <Input
              v-bind="componentField"
              type="text"
              :autocomplete="`${addressType} tel`"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      </FormField>
    </FormGrid>
  </FormGridWrap>
</template>
