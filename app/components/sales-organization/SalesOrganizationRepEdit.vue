<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import * as z from 'zod';
import type { PlainDataItem, SalesRep, SalesRepDraft } from '#shared/types';
import type { SalesRepDraftIssue } from '@/utils/sales-rep';

const props = withDefaults(
  defineProps<{
    /** The saved rep; none for a new one. */
    saved?: SalesRep;
    organizationName: string;
    studioUserOptions: PlainDataItem[];
    /** The picked Studio user's name: a rep without a storefront login shows it. */
    studioUserName?: string;
    /** A new rep starts with its Studio login switched on. */
    studioByDefault?: boolean;
  }>(),
  { saved: undefined, studioUserName: '', studioByDefault: false },
);

const draft = defineModel<SalesRepDraft>('draft', { required: true });

const { t } = useI18n();
const isNew = computed(() => !props.saved);

const issueMessage = (issue: SalesRepDraftIssue) => {
  switch (issue.path) {
    case 'firstName':
      return t('entity_required', { entityKey: 'person.first_name' });
    case 'lastName':
      return t('entity_required', { entityKey: 'person.last_name' });
    case 'email':
      return issue.code === 'required'
        ? t('entity_required', { entityKey: 'email' })
        : t('form.invalid_email');
    case 'logins':
      return t('sales_organisations.rep_login_required');
  }
};

// The rules live in salesRepDraftIssues, so the page can check a rep that
// isn't open before it saves.
const validationSchema = computed(() =>
  toTypedSchema(
    z
      .object({
        active: z.boolean(),
        storefront: z.boolean(),
        email: z.string(),
        firstName: z.string(),
        lastName: z.string(),
        phone: z.string(),
        apiUsername: z.string(),
      })
      .superRefine((values, ctx) => {
        for (const issue of salesRepDraftIssues(values, {
          isNew: isNew.value,
        })) {
          ctx.addIssue({
            code: 'custom',
            path: [issue.path],
            message: issueMessage(issue),
          });
        }
      }),
  ),
);

const form = useForm({
  validationSchema,
  initialValues: { ...draft.value },
});

const toDraft = (values: Partial<SalesRepDraft>): SalesRepDraft => ({
  active: values.active ?? true,
  storefront: values.storefront ?? false,
  email: values.email ?? '',
  firstName: values.firstName ?? '',
  lastName: values.lastName ?? '',
  phone: values.phone ?? '',
  apiUsername: values.apiUsername ?? '',
});

watch(
  form.values,
  (values) => {
    draft.value = toDraft(values);
  },
  { deep: true },
);

// The Studio switch is view state: it can be on before a user is picked.
const studioOn = ref(
  !!draft.value.apiUsername || (isNew.value && props.studioByDefault),
);
const setStudio = (on: boolean) => {
  studioOn.value = on;
  if (!on) form.setFieldValue('apiUsername', '');
  showLoginError.value = true;
};

// Save creates the rep, or a reload brings new values: take them in.
watch(
  () => props.saved,
  () => {
    form.resetForm({ values: { ...draft.value } }, { force: true });
    studioOn.value = !!draft.value.apiUsername;
  },
);

// Shown once a login switch has been touched, or once Save asked.
const showLoginError = ref(false);
const loginError = computed(() =>
  showLoginError.value && !salesRepHasLogin(toDraft(form.values))
    ? t('sales_organisations.rep_login_required')
    : '',
);

const storefront = computed(() => !!form.values.storefront);
const title = computed(() => {
  const name = storefront.value
    ? fullName(form.values)
    : props.saved?.displayName || props.studioUserName;
  return name || t('new_entity', { entityKey: 'sales_rep' });
});
const readOnlyName = computed(
  () => props.saved?.displayName || props.studioUserName,
);

const storefrontDescription = computed(() => {
  if (isNew.value) return t('sales_organisations.rep_storefront_description');
  return storefront.value
    ? t('sales_organisations.rep_storefront_saved_on', {
        email: draft.value.email,
      })
    : t('sales_organisations.rep_storefront_saved_off');
});

/** Validates every field and shows what's wrong. */
const validate = async (): Promise<boolean> => {
  showLoginError.value = true;
  const { valid } = await form.validate();
  return valid;
};

defineExpose({ validate });
</script>

<template>
  <div class="flex flex-col gap-4">
    <ContentEditCard
      :title="title"
      :description="
        $t('sales_organisations.rep_sells_for', { name: organizationName })
      "
    >
      <FormField v-slot="{ value, handleChange }" name="active">
        <ContentSwitch
          :label="$t('active')"
          :description="
            value
              ? $t('sales_organisations.rep_active_description')
              : $t('sales_organisations.rep_inactive_description')
          "
          :checked="value"
          @update:checked="handleChange"
        />
      </FormField>
    </ContentEditCard>

    <ContentEditCard :title="$t('details')">
      <FormGridWrap>
        <template v-if="storefront">
          <FormGrid design="1+1">
            <FormField
              v-slot="{ componentField }"
              name="firstName"
              :validate-on-blur="true"
              keep-value
            >
              <FormItem>
                <FormLabel>{{ $t('person.first_name') }}</FormLabel>
                <FormControl>
                  <Input v-bind="componentField" type="text" />
                </FormControl>
                <FormMessage />
              </FormItem>
            </FormField>
            <FormField
              v-slot="{ componentField }"
              name="lastName"
              :validate-on-blur="true"
              keep-value
            >
              <FormItem>
                <FormLabel>{{ $t('person.last_name') }}</FormLabel>
                <FormControl>
                  <Input v-bind="componentField" type="text" />
                </FormControl>
                <FormMessage />
              </FormItem>
            </FormField>
          </FormGrid>
          <FormGrid design="1+1">
            <FormField
              v-if="isNew"
              v-slot="{ componentField }"
              name="email"
              :validate-on-blur="true"
              keep-value
            >
              <FormItem>
                <FormLabel>{{ $t('email') }}</FormLabel>
                <FormControl>
                  <Input
                    v-bind="componentField"
                    type="email"
                    autocomplete="off"
                  />
                </FormControl>
                <FormDescription>
                  {{ $t('sales_organisations.rep_email_description') }}
                </FormDescription>
                <FormMessage />
              </FormItem>
            </FormField>
            <FormField v-else name="email" keep-value>
              <FormItem>
                <FormLabel>{{ $t('email') }}</FormLabel>
                <FormControl>
                  <Input :model-value="draft.email" type="email" disabled />
                </FormControl>
                <FormDescription>
                  {{ $t('sales_organisations.rep_email_locked') }}
                </FormDescription>
              </FormItem>
            </FormField>
            <FormField
              v-slot="{ componentField }"
              name="phone"
              :validate-on-blur="true"
              keep-value
            >
              <FormItem>
                <FormLabel :optional="true">{{ $t('person.phone') }}</FormLabel>
                <FormControl>
                  <Input v-bind="componentField" type="tel" />
                </FormControl>
                <FormMessage />
              </FormItem>
            </FormField>
          </FormGrid>
        </template>
        <FormGrid v-else design="1">
          <FormField name="readOnlyName">
            <FormItem>
              <FormLabel>{{ $t('name') }}</FormLabel>
              <FormControl>
                <Input :model-value="readOnlyName" type="text" disabled />
              </FormControl>
              <FormDescription>
                {{ $t('sales_organisations.rep_details_need_storefront') }}
              </FormDescription>
            </FormItem>
          </FormField>
        </FormGrid>
      </FormGridWrap>
    </ContentEditCard>

    <ContentEditCard
      :title="$t('sales_organisations.rep_logins')"
      :description="$t('sales_organisations.rep_logins_description')"
    >
      <div class="flex flex-col gap-4">
        <FormField v-slot="{ value, handleChange }" name="storefront">
          <ContentSwitch
            :label="$t('sales_organisations.rep_storefront')"
            :description="storefrontDescription"
            :locked="!isNew"
            :disabled-tooltip="$t('sales_organisations.rep_storefront_locked')"
            :checked="value"
            @update:checked="
              (on?: boolean) => {
                handleChange(on);
                showLoginError = true;
              }
            "
          >
            <template v-if="isNew" #default>
              <p class="text-muted-foreground text-sm">
                {{ $t('sales_organisations.rep_storefront_existing') }}
              </p>
            </template>
          </ContentSwitch>
        </FormField>
        <ContentSwitch
          :label="$t('sales_organisations.rep_studio')"
          :description="$t('sales_organisations.rep_studio_description')"
          :checked="studioOn"
          @update:checked="setStudio(!!$event)"
        >
          <FormField v-slot="{ componentField }" name="apiUsername">
            <FormItem>
              <FormLabel>{{ $t('user') }}</FormLabel>
              <FormControl>
                <FormInputSelectSearch
                  :data-set="studioUserOptions"
                  entity-key="user"
                  :model-value="componentField.modelValue"
                  @update:model-value="componentField['onUpdate:modelValue']"
                />
              </FormControl>
              <FormDescription>
                {{ $t('sales_organisations.rep_studio_user_description') }}
              </FormDescription>
              <FormMessage />
            </FormItem>
          </FormField>
        </ContentSwitch>
        <p
          v-if="loginError"
          role="alert"
          class="text-destructive pl-1.5 text-[0.8rem] font-medium"
        >
          {{ loginError }}
        </p>
      </div>
    </ContentEditCard>
  </div>
</template>
