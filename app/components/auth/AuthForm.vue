<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import * as z from 'zod';
import type {
  LoginCredentials,
  AuthFormMode,
  LoginFormValues,
  ForgotPasswordFormValues,
  ResetPasswordFormValues,
} from '#shared/types';
import type { ComponentPublicInstance } from 'vue';

/** The account step gets a search field above this many accounts. */
const ACCOUNT_SEARCH_THRESHOLD = 5;

const props = withDefaults(
  defineProps<{
    loading?: boolean;
    showInvalid?: boolean;
    /** With `showInvalid`: the auth service answered 429. */
    rateLimited?: boolean;
    /** With `showInvalid`: the auth service failed, not the credentials. */
    unavailable?: boolean;
    /** Studio signed the user out close to the session cap. */
    sessionEnded?: boolean;
    /** With `showInvalid`: the user isn't in the account they picked (403). */
    accountNotAllowed?: boolean;
    mode: AuthFormMode;
    mfaMethod?: string;
    accounts?: AuthAccounts[];
    token?: string;
  }>(),
  {
    loading: false,
    showInvalid: false,
    rateLimited: false,
    unavailable: false,
    sessionEnded: false,
    accountNotAllowed: false,
    mfaMethod: '',
  },
);

const emit = defineEmits<{
  (event: 'login', credentials: LoginCredentials): void;
  (event: 'verify' | 'set-account', data: string): void;
  (event: 'set-mode', mode: AuthFormMode): void;
}>();

const { geinsLogError } = useGeinsLog('components/AuthForm.vue');
const { brand, brandName } = useBrand();
const { t } = useI18n();
const {
  public: { baseUrl },
} = useRuntimeConfig();
const { userApi } = useGeinsRepository();

// Computed mode helpers
const loginMode = computed(() => props.mode === 'login');
const verifyMode = computed(() => props.mode === 'verify');
const accountMode = computed(() => props.mode === 'account');
const forgotPasswordMode = computed(() => props.mode === 'forgot-password');
const resetPasswordMode = computed(() => props.mode === 'reset-password');
const logoutMode = computed(() => props.mode === 'logout');

// State management
const resetRequestSuccess = ref(false);
const resetRequestError = ref(false);
const resetSuccess = ref(false);
const resetLoading = ref(false);
const verificationCode = ref<string[]>([]);
const pinInput = useTemplateRef<ComponentPublicInstance>('pinInput');
const accountSearch = ref('');
const accountSearchBox = useTemplateRef<HTMLElement>('accountSearchBox');

// Create a unified form schema that switches based on mode
const formSchema = computed(() => {
  if (loginMode.value) {
    return toTypedSchema(
      z.object({
        email: z.string().email({ message: t('form.invalid_email') }),
        password: z.string().min(6, { message: t('auth.password_min_length') }),
        rememberMe: z.boolean().optional(),
      }),
    );
  }

  if (forgotPasswordMode.value) {
    return toTypedSchema(
      z.object({
        email: z.string().email({ message: t('form.invalid_email') }),
      }),
    );
  }

  if (resetPasswordMode.value) {
    return toTypedSchema(createPasswordResetSchema(t));
  }

  // Default empty schema
  return toTypedSchema(z.object({}));
});

// Single form instance that updates based on mode
const form = useForm({
  validationSchema: formSchema,
});

// Reset form when mode changes
watch(
  () => props.mode,
  (newMode, oldMode) => {
    let email = '';
    if (oldMode === 'login' && newMode === 'forgot-password') {
      const values = form.values as LoginFormValues;
      email = values.email || '';
    }
    form.resetForm();
    verificationCode.value = [];
    accountSearch.value = '';
    resetRequestSuccess.value = false;
    resetSuccess.value = false;
    if (newMode === 'forgot-password') {
      form.setValues({
        email,
      });
    }
  },
);

// Watch for external showInvalid changes
watchEffect(() => {
  if (props.showInvalid) {
    form.validate();
  }
});

// Auto-focus email input on mount
onMounted(async () => {
  if (loginMode.value) {
    await nextTick();
    const emailField = document.getElementById('email');
    if (emailField instanceof HTMLInputElement) {
      emailField.focus();
    }
  }
});

const focusFirstCodeBox = () => {
  pinInput.value?.$el.querySelector('input')?.focus();
};

watch(
  verifyMode,
  (isVerify) => {
    if (isVerify) focusFirstCodeBox();
  },
  { flush: 'post' },
);

onMounted(() => {
  if (verifyMode.value) focusFirstCodeBox();
});

// Feedback messages
const sessionEndedNotice = computed(
  () => props.sessionEnded && loginMode.value && !props.showInvalid,
);

const feedbackVisible = computed(() => {
  return (
    props.showInvalid ||
    resetRequestSuccess.value ||
    resetSuccess.value ||
    resetRequestError.value ||
    sessionEndedNotice.value
  );
});

const feedbackType = computed(() => {
  if (resetSuccess.value) return 'positive';
  if (resetRequestSuccess.value) return 'info';
  if (props.showInvalid || resetRequestError.value) return 'negative';
  return 'info';
});

const feedbackTitle = computed(() => {
  if (resetSuccess.value) return t('auth.password_reset_success_title');
  if (resetRequestSuccess.value)
    return t('auth.password_reset_requested_title');
  if (resetRequestError.value) return t('auth.password_reset_error_title');
  if (props.showInvalid && props.rateLimited) {
    return t('auth.too_many_attempts_title');
  }
  if (props.showInvalid && props.unavailable) {
    return t('auth.general_error_title');
  }
  if (props.showInvalid && props.accountNotAllowed) {
    return t('auth.account_not_allowed_title');
  }
  if (props.showInvalid) {
    switch (props.mode) {
      case 'login':
        return t('auth.invalid_credentials_title');
      case 'verify':
        return t('auth.invalid_code_title');
      case 'reset-password':
        return t('auth.reset_password_error_title');
      default:
        return t('auth.general_error_title');
    }
  }
  if (sessionEndedNotice.value) return t('auth.session_ended_title');
  return '';
});

const feedbackDescription = computed(() => {
  if (resetSuccess.value) return t('auth.password_reset_success_description');
  if (resetRequestSuccess.value)
    return t('auth.password_reset_requested_description');
  if (resetRequestError.value)
    return t('auth.password_reset_error_description');
  if (props.showInvalid && props.rateLimited) {
    return t('auth.too_many_attempts_description');
  }
  if (props.showInvalid && props.unavailable) {
    return t('auth.general_error_description');
  }
  if (props.showInvalid && props.accountNotAllowed) {
    return t('auth.account_not_allowed_description');
  }
  if (props.showInvalid) {
    switch (props.mode) {
      case 'login':
        return t('auth.invalid_credentials_description');
      case 'verify':
        return t('auth.invalid_code_description');
      case 'reset-password':
        return t('auth.reset_password_error_description');
      default:
        return t('auth.general_error_description');
    }
  }
  if (sessionEndedNotice.value) return t('auth.session_ended_description');
  return '';
});

// Card title and description
const cardTitle = computed(() => {
  if (verifyMode.value) return t('auth.verify_title');
  if (accountMode.value) return t('auth.select_account');
  if (forgotPasswordMode.value) return t('auth.forgot_password');
  if (resetPasswordMode.value) return t('auth.reset_password');
  if (logoutMode.value) return t('auth.logging_out');
  return t('auth.login_title');
});

const cardDescription = computed(() => {
  if (verifyMode.value && props.mfaMethod.length > 0) {
    return `${t('auth.verify_description')} ${props.mfaMethod}`;
  }
  if (accountMode.value) return t('auth.select_account_description');
  if (forgotPasswordMode.value) return t('auth.forgot_password_description');
  if (resetPasswordMode.value) return t('auth.reset_password_description');
  if (!logoutMode.value) return t('auth.login_description');
  return '';
});

// Account selection — sorted alphabetically
const accounts = computed(() =>
  [...(props.accounts || [])].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  ),
);

const showAccountSearch = computed(
  () => accountMode.value && accounts.value.length > ACCOUNT_SEARCH_THRESHOLD,
);

// Hidden while the picked account loads, so a refused pick focuses it again.
const accountSearchVisible = computed(
  () => showAccountSearch.value && !props.loading,
);
const focusAccountSearch = () => {
  accountSearchBox.value?.querySelector('input')?.focus();
};
watch(
  accountSearchVisible,
  (visible) => {
    if (visible) focusAccountSearch();
  },
  { flush: 'post' },
);
onMounted(() => {
  if (accountSearchVisible.value) focusAccountSearch();
});

const visibleAccounts = computed(() => {
  const query = accountSearch.value.trim().toLowerCase();
  if (!showAccountSearch.value || !query) return accounts.value;
  return accounts.value.filter((account) =>
    account.name.toLowerCase().includes(query),
  );
});

// Button text
const buttonText = computed(() => {
  if (verifyMode.value) return t('verify');
  if (forgotPasswordMode.value) return t('auth.send_reset_link');
  if (resetPasswordMode.value) return t('auth.reset_password');
  return t('log_in');
});

// Form submission handlers
const handleLogin = async () => {
  const validation = await form.validate();
  if (!validation.valid) return;

  const values = form.values as LoginFormValues;
  const credentials: LoginCredentials = {
    username: values.email || '',
    password: values.password || '',
    rememberMe: values.rememberMe || false,
  };

  emit('login', credentials);
};

const handleVerify = () => {
  if (verificationCode.value.length < 6) return;
  const code = verificationCode.value.join('');
  emit('verify', code);
};

const handleForgotPassword = async () => {
  const validation = await form.validate();
  if (!validation.valid) return;

  resetLoading.value = true;
  try {
    const values = form.values as ForgotPasswordFormValues;
    await userApi.password.beginRestore(
      values.email || '',
      `${baseUrl}/auth/reset-password?token={token}`,
    );
    resetRequestSuccess.value = true;
  } catch (error) {
    const message = getErrorMessage(error);
    geinsLogError('error requesting password reset:', message);
    resetRequestError.value = true;
    // Re-emit to parent for error handling
    emit('set-mode', 'forgot-password');
  } finally {
    resetLoading.value = false;
  }
};

const handleResetPassword = async () => {
  const validation = await form.validate();
  if (!validation.valid) return;

  resetLoading.value = true;
  try {
    const values = form.values as ResetPasswordFormValues;
    await userApi.password.restore(
      String(props.token),
      values.newPassword || '',
    );
    resetSuccess.value = true;
  } catch (error) {
    const message = getErrorMessage(error);
    geinsLogError('error resetting password:', message);
    // Re-emit to parent for error handling
    emit('set-mode', 'reset-password');
  } finally {
    resetLoading.value = false;
  }
};

const handleSubmit = () => {
  if (loginMode.value) {
    handleLogin();
  } else if (verifyMode.value) {
    handleVerify();
  } else if (forgotPasswordMode.value) {
    handleForgotPassword();
  } else if (resetPasswordMode.value) {
    handleResetPassword();
  }
};

const backToLogin = () => {
  verificationCode.value = [];
  resetRequestSuccess.value = false;
  resetRequestError.value = false;
  resetSuccess.value = false;
  emit('set-mode', 'login');
};
</script>

<template>
  <div class="flex w-full max-w-sm flex-col gap-6">
    <Card class="py-6 shadow-sm">
      <CardHeader class="text-center">
        <CardTitle class="text-xl">
          {{ cardTitle }}
        </CardTitle>
        <CardDescription v-if="cardDescription">
          <template v-if="verifyMode && mfaMethod.length > 0">
            {{ $t('auth.verify_description') }}
            <strong>{{ mfaMethod }}</strong>
          </template>
          <template v-else>
            {{ cardDescription }}
          </template>
        </CardDescription>
      </CardHeader>
      <CardContent class="mt-4 flex flex-col justify-center pb-3">
        <Feedback v-if="feedbackVisible" :type="feedbackType" class="mb-4">
          <template #title>
            {{ feedbackTitle }}
          </template>
          <template #description>
            {{ feedbackDescription }}
          </template>
          <template v-if="resetSuccess" #actions>
            <Button variant="secondary" size="sm" as-child>
              <NuxtLink to="/auth/login">{{ $t('auth.go_to_login') }}</NuxtLink>
            </Button>
          </template>
        </Feedback>

        <!-- Login Form -->
        <form
          v-if="loginMode"
          class="grid gap-4"
          @submit.prevent="handleSubmit"
        >
          <FormField v-slot="{ componentField }" name="email">
            <FormItem>
              <FormLabel>{{ $t('email') }}</FormLabel>
              <FormControl>
                <Input
                  id="email"
                  v-bind="componentField"
                  type="email"
                  tabindex="1"
                  placeholder="user@geins.io"
                  autocomplete="email"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          </FormField>

          <FormField v-slot="{ componentField }" name="password">
            <FormItem>
              <div class="flex items-center">
                <FormLabel>{{ $t('password') }}</FormLabel>
                <Button
                  variant="link"
                  tabindex="3"
                  type="button"
                  class="ml-auto h-auto p-0 pb-1 text-xs underline-offset-4 hover:underline sm:h-auto"
                  @click="$emit('set-mode', 'forgot-password')"
                >
                  {{ $t('auth.forgot_password') }}
                </Button>
              </div>
              <FormControl>
                <Input
                  v-bind="componentField"
                  type="password"
                  tabindex="2"
                  autocomplete="current-password"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          </FormField>

          <Button type="submit" class="h-9 w-full" :loading="loading">
            {{ buttonText }}
          </Button>
        </form>

        <!-- Forgot Password Form -->
        <form
          v-else-if="forgotPasswordMode"
          class="grid gap-4"
          @submit.prevent="handleSubmit"
        >
          <FormField v-slot="{ componentField }" name="email">
            <FormItem>
              <FormLabel>{{ $t('email') }}</FormLabel>
              <FormControl>
                <Input
                  v-bind="componentField"
                  type="email"
                  tabindex="1"
                  placeholder="user@geins.io"
                  autocomplete="email"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          </FormField>

          <Button type="submit" class="h-9 w-full" :loading="resetLoading">
            {{ buttonText }}
          </Button>
        </form>

        <!-- Reset Password Form -->
        <form
          v-else-if="resetPasswordMode"
          class="grid gap-4"
          @submit.prevent="handleSubmit"
        >
          <FormField v-slot="{ componentField }" name="newPassword">
            <FormItem>
              <FormLabel>{{ $t('new_password') }}</FormLabel>
              <FormControl>
                <Input
                  v-bind="componentField"
                  type="password"
                  tabindex="1"
                  autocomplete="new-password"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          </FormField>

          <FormField v-slot="{ componentField }" name="passwordRepeat">
            <FormItem>
              <FormLabel>{{ $t('repeat_password') }}</FormLabel>
              <FormControl>
                <Input
                  v-bind="componentField"
                  type="password"
                  tabindex="2"
                  autocomplete="new-password"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          </FormField>

          <Button type="submit" class="h-9 w-full" :loading="resetLoading">
            {{ buttonText }}
          </Button>
        </form>

        <!-- Verification Form -->
        <div v-else-if="verifyMode" class="grid gap-4">
          <div class="flex justify-center">
            <PinInput
              id="pin-input"
              ref="pinInput"
              v-model="verificationCode"
              placeholder="⚬"
              :otp="true"
              @complete="handleVerify"
            >
              <PinInputGroup>
                <PinInputSlot
                  v-for="(id, index) in 6"
                  :key="id"
                  :index="index"
                  class="w-1/6 placeholder:font-[family-name:system-ui]"
                />
              </PinInputGroup>
            </PinInput>
          </div>
          <Button class="h-9 w-full" :loading="loading">
            {{ buttonText }}
          </Button>
        </div>

        <!-- Account Selection -->
        <div v-else-if="accountMode || logoutMode" class="grid gap-4">
          <div v-if="accountSearchVisible" ref="accountSearchBox" class="px-2">
            <InputGroup>
              <InputGroupInput
                v-model="accountSearch"
                type="search"
                autocomplete="off"
                :placeholder="$t('search_entity', { entityKey: 'account' }, 2)"
                :aria-label="$t('search_entity', { entityKey: 'account' }, 2)"
              />
              <InputGroupAddon>
                <LucideSearch class="size-4" aria-hidden="true" />
              </InputGroupAddon>
            </InputGroup>
          </div>
          <!-- The vertical padding keeps the scroll box from clipping a focus ring. -->
          <ul
            v-if="!loading"
            class="-my-1 flex max-h-60 scroll-py-1 flex-col gap-2 overflow-auto px-2 py-1"
          >
            <li
              v-for="account in visibleAccounts"
              :key="account.accountKey"
              class="w-full"
            >
              <Button
                variant="secondary"
                class="flex w-full"
                size="lg"
                @click="$emit('set-account', account.accountKey)"
              >
                <BrandLogoSymbol
                  class="mr-auto size-4"
                  :font-controlled="false"
                />
                <span class="mr-auto">{{ account.name }}</span>
              </Button>
            </li>
            <li
              v-if="visibleAccounts.length === 0"
              class="text-muted-foreground text-center text-xs"
            >
              {{ $t('no_entity_found', { entityKey: 'account' }, 2) }}
            </li>
          </ul>
          <div
            v-else
            class="text-primary relative flex items-center justify-center py-8"
          >
            <LucideLoaderCircle class="size-10 animate-spin" />
          </div>
        </div>

        <Button
          v-if="
            verifyMode || accountMode || forgotPasswordMode || resetPasswordMode
          "
          variant="link"
          class="mx-auto mt-2 -mb-2"
          @click="backToLogin"
        >
          {{ $t('back_to_login') }}
        </Button>
      </CardContent>
    </Card>
    <FieldDescription
      v-if="!resetPasswordMode"
      class="px-11 text-center text-sm"
    >
      <i18n-t keypath="auth.new_to_studio" scope="global">
        <template #brandName>{{ brandName }}</template>
        <template #link>
          <a
            :href="brand.website.url"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ brand.website.label }}
          </a>
        </template>
      </i18n-t>
    </FieldDescription>
  </div>
</template>
