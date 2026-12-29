<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import * as z from 'zod';
import type {
  ChangelogEntry,
  PlainDataItem,
  SalesOrganization,
  SalesRep,
  SalesRepDraft,
  SalesRepDraftDetails,
  User,
} from '#shared/types';
import type { UseSalesRepGrantOptionsReturnType } from '@/composables/customers/useSalesRepGrantOptions';
import type { SalesRepDraftIssue } from '@/utils/sales-rep';

const props = withDefaults(
  defineProps<{
    /** The saved rep; none for a new one. */
    saved?: SalesRep;
    /** The saved organisation: its name, and its grants every rep holds. */
    organization?: SalesOrganization;
    studioUserOptions: PlainDataItem[];
    /** The picked Studio user's name: the title of a rep without a storefront login. */
    studioUserName?: string;
    /** The Studio users: a new rep's storefront details start from the picked one's. */
    studioUsers?: User[];
    /** Other reps' storefront logins, lowercase: a new rep can't use one. */
    takenEmails?: Set<string>;
    /** A new rep starts with its Studio login switched on. */
    studioByDefault?: boolean;
    /** The organisation is active, saved and on screen: its reps can get an invite. */
    organizationActive?: boolean;
    /** The page has unsaved changes: "Can act for" still shows the last save. */
    unsavedChanges?: boolean;
    /** The company and district lists the grant cards pick from, loaded once per page. */
    grantOptions: UseSalesRepGrantOptionsReturnType;
  }>(),
  {
    saved: undefined,
    organization: undefined,
    studioUserName: '',
    studioUsers: () => [],
    takenEmails: () => new Set<string>(),
    studioByDefault: false,
    organizationActive: true,
    unsavedChanges: false,
  },
);

const draft = defineModel<SalesRepDraft>('draft', { required: true });
const emit = defineEmits<{ invited: [] }>();

const { t } = useI18n();
const isNew = computed(() => !props.saved);
const organizationName = computed(() => props.organization?.name ?? '');

const issueMessage = (issue: SalesRepDraftIssue) => {
  switch (issue.path) {
    case 'firstName':
      return t('entity_required', { entityKey: 'person.first_name' });
    case 'lastName':
      return t('entity_required', { entityKey: 'person.last_name' });
    case 'email':
      if (issue.code === 'taken') return t('sales_organisations.add_rep_taken');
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
          takenEmails: props.takenEmails,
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

// The form holds the details; the grant cards write their ids to the draft.
const toDetails = (
  values: Partial<SalesRepDraftDetails>,
): SalesRepDraftDetails => ({
  active: values.active ?? true,
  storefront: values.storefront ?? false,
  email: values.email ?? '',
  firstName: values.firstName ?? '',
  lastName: values.lastName ?? '',
  phone: values.phone ?? '',
  apiUsername: values.apiUsername ?? '',
});

const form = useForm({
  validationSchema,
  initialValues: toDetails(draft.value),
});

watch(
  form.values,
  (values) => {
    draft.value = { ...draft.value, ...toDetails(values) };
  },
  { deep: true },
);

// GRANTS
// The rep's own; the organisation's show on the cards but stay its own.
const districtIds = computed({
  get: () => draft.value.districtIds,
  set: (ids: string[]) => (draft.value = { ...draft.value, districtIds: ids }),
});
const accountIds = computed({
  get: () => draft.value.accountIds,
  set: (ids: string[]) => (draft.value = { ...draft.value, accountIds: ids }),
});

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
    form.resetForm({ values: toDetails(draft.value) }, { force: true });
    studioOn.value = !!draft.value.apiUsername;
  },
);

// Shown once a login switch has been touched, or once Save asked.
const showLoginError = ref(false);
const loginError = computed(() =>
  showLoginError.value && !salesRepHasLogin(toDetails(form.values))
    ? t('sales_organisations.rep_login_required')
    : '',
);

const storefront = computed(() => !!form.values.storefront);

// The other reps can load after the email is typed, or free it again.
const emailTaken = computed(() =>
  props.takenEmails.has(form.values.email?.trim().toLowerCase() ?? ''),
);
watch(emailTaken, () => form.validate({ mode: 'validated-only' }));

const studioUser = computed(() =>
  props.studioUsers.find((user) => user._id === form.values.apiUsername),
);
let filledFrom: User | undefined;
watch([storefront, studioUser], ([on, user]) => {
  if (!isNew.value || !on || !user) return;
  const details = salesRepDetailsFromStudioUser(
    toDetails(form.values),
    user,
    filledFrom,
  );
  filledFrom = user;
  form.setValues(details, false);
  // Either way clears "required" on a field left empty before. The email is
  // checked at once: it may be another rep's.
  if (details.email) form.validateField('email');
  else form.validate({ mode: 'validated-only' });
});

const title = computed(
  () =>
    salesRepDraftName(
      { saved: props.saved, draft: draft.value },
      props.studioUserName,
    ) || t('new_entity', { entityKey: 'sales_rep' }),
);

// INVITE
// The API keeps no invite state, so "sent" only lasts this session.
const inviteOpen = ref(false);
const inviteSent = ref(false);
const onInviteSent = () => {
  inviteSent.value = true;
  emit('invited');
};
const inviteBlock = computed(() =>
  props.saved
    ? salesRepInviteBlock(props.saved, draft.value, props.organizationActive)
    : null,
);
const inviteText = computed(() => {
  if (isNew.value) return t('sales_organisations.invite_save_first');
  if (inviteBlock.value === 'inactive') {
    return t('sales_organisations.invite_rep_inactive');
  }
  if (inviteBlock.value === 'activation_unsaved') {
    return t('sales_organisations.invite_rep_activation_unsaved');
  }
  if (inviteBlock.value === 'organization_inactive') {
    return t('sales_organisations.invite_organization_inactive', {
      name: organizationName.value,
    });
  }
  return inviteSent.value
    ? t('sales_organisations.invite_sent')
    : t('sales_organisations.invite_row_description');
});

// CHANGELOG
// The changelog's name for a rep, not its `_type` (`geins.wholesale_sales_rep`).
const CHANGELOG_ENTITY = 'salesrep';
const { changelogApi } = useGeinsRepository();
const { geinsLogError } = useGeinsLog(
  'components/sales-organization/SalesOrganizationRepEdit.vue',
);
const changelogEntries = ref<ChangelogEntry[]>([]);
const changelogLoading = ref(false);
const changelogError = ref(false);
const fetchChangelog = async () => {
  if (!props.saved) return;
  changelogLoading.value = true;
  changelogError.value = false;
  try {
    const entries = await changelogApi.getForEntity(
      CHANGELOG_ENTITY,
      props.saved._id,
    );
    changelogEntries.value = Array.isArray(entries) ? entries : [];
  } catch (err) {
    geinsLogError('failed to fetch changelog:', err);
    changelogError.value = true;
  } finally {
    changelogLoading.value = false;
  }
};
// One call per rep opened, and again only when a Save changed the rep: every
// reload hands each rep a new `saved` object, changed or not.
watch(() => props.saved && JSON.stringify(props.saved), fetchChangelog, {
  immediate: true,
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

    <ContentEditCard
      :title="$t('sales_organisations.rep_works_in')"
      :description="$t('sales_organisations.rep_works_in_description')"
    >
      <div class="flex flex-col gap-4">
        <p v-if="!draft.active" class="text-muted-foreground text-sm">
          {{ $t('sales_organisations.rep_works_in_paused') }}
        </p>
        <FormField v-slot="{ value, handleChange }" name="storefront">
          <ContentSwitch
            :label="$t('sales_organisations.rep_storefront')"
            :description="$t('sales_organisations.rep_storefront_description')"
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
            <div class="flex flex-col gap-4">
              <Feedback type="info">
                <template #title>
                  {{ $t('sales_organisations.rep_account_note_title') }}
                </template>
                <template #description>
                  {{
                    isNew
                      ? $t('sales_organisations.rep_account_note_new')
                      : $t('sales_organisations.rep_account_note')
                  }}
                </template>
              </Feedback>
              <FormGridWrap>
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
                        <Input
                          :model-value="draft.email"
                          type="email"
                          disabled
                        />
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
                      <FormLabel :optional="true">
                        {{ $t('person.phone') }}
                      </FormLabel>
                      <FormControl>
                        <Input v-bind="componentField" type="tel" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  </FormField>
                </FormGrid>
              </FormGridWrap>
              <Item variant="outline">
                <ItemMedia variant="icon">
                  <LucideMail class="text-muted-foreground" />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{{ $t('invite') }}</ItemTitle>
                  <ItemDescription>{{ inviteText }}</ItemDescription>
                </ItemContent>
                <ItemActions v-if="saved">
                  <ButtonIcon
                    icon="send"
                    variant="secondary"
                    size="sm"
                    :disabled="!!inviteBlock"
                    @click="inviteOpen = true"
                  >
                    {{
                      inviteSent
                        ? $t('sales_organisations.invite_send_again')
                        : $t('send_entity', { entityKey: 'invite' })
                    }}
                  </ButtonIcon>
                </ItemActions>
              </Item>
            </div>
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
              <FormLabel>
                {{ $t('sales_organisations.rep_studio_user') }}
              </FormLabel>
              <FormControl>
                <FormInputSelectSearch
                  :data-set="studioUserOptions"
                  entity-key="user"
                  :model-value="componentField.modelValue"
                  @update:model-value="componentField['onUpdate:modelValue']"
                />
              </FormControl>
              <FormDescription v-if="!componentField.modelValue">
                {{ $t('sales_organisations.rep_studio_user_none') }}
              </FormDescription>
              <FormDescription v-else-if="!storefront">
                {{ $t('sales_organisations.rep_studio_user_source') }}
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
    <SalesOrganizationRepDistricts
      v-model="districtIds"
      :organization-name="organizationName"
      :organization-grants="organization?.districts"
      :saved-grants="saved?.districts"
      :grant-options="grantOptions"
    />
    <SalesOrganizationRepCompanies
      v-model="accountIds"
      :organization-name="organizationName"
      :organization-grants="organization?.accounts"
      :saved-grants="saved?.accounts"
      :grant-options="grantOptions"
    />
    <SalesOrganizationRepReach
      :saved="saved"
      :organization="organization"
      :unsaved-changes="unsavedChanges"
    />
    <ContentEditCard
      v-if="saved"
      :title="$t('changelog.tab_title')"
      :description="$t('sales_organisations.rep_changelog_description')"
    >
      <ContentChangelog
        :entries="changelogEntries"
        :loading="changelogLoading"
        :error="changelogError"
        @retry="fetchChangelog"
      />
    </ContentEditCard>
    <SalesOrganizationRepDialogInvite
      v-if="saved?.user"
      v-model:open="inviteOpen"
      :sales-rep-id="saved._id"
      :email="saved.user._id"
      :again="inviteSent"
      @sent="onInviteSent"
    />
  </div>
</template>
