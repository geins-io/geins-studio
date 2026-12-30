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
  ResetCodeFormValues,
} from '#shared/types';
import type { ComponentPublicInstance } from 'vue';

/** The account step gets a search field above this many accounts. */
const ACCOUNT_SEARCH_THRESHOLD = 5;

const RESET_CODE_LENGTH = 8;
/** The API stops accepting codes for a request after this many wrong ones. */
const RESET_CODE_MAX_ATTEMPTS = 5;
/**
 * The API silently skips an email within 60 s of the last one. It counts from
 * when it sends, a moment after it answers, hence the margin.
 */
const RESET_CODE_COOLDOWN_MS = 75_000;

type ResetFeedback =
  | 'requested'
  | 'request-failed'
  | 'invalid-code'
  | 'blocked'
  | 'code-failed'
  | 'invalid-link'
  | 'link-failed'
  | 'rate-limited'
  | 'success';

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
const { userApi } = useGeinsRepository();

// Computed mode helpers
const loginMode = computed(() => props.mode === 'login');
const verifyMode = computed(() => props.mode === 'verify');
const accountMode = computed(() => props.mode === 'account');
const forgotPasswordMode = computed(() => props.mode === 'forgot-password');
const resetPasswordMode = computed(() => props.mode === 'reset-password');
const logoutMode = computed(() => props.mode === 'logout');

// State management
const resetFeedback = ref<ResetFeedback | null>(null);
const resetSuccess = computed(() => resetFeedback.value === 'success');
const resetLoading = ref(false);
/**
 * The last code request. Kept when the user leaves the step: a new request
 * inside the cooldown sends no email, and the code they have wouldn't fit it.
 */
const codeRequest = ref<{
  email: string;
  requestId: string;
  sentAt: number;
  failedAttempts: number;
} | null>(null);
const codeRequestBlocked = computed(
  () => (codeRequest.value?.failedAttempts ?? 0) >= RESET_CODE_MAX_ATTEMPTS,
);
const codeRequested = ref(false);
/** Stays true once the code is filled in, so a wrong code keeps the passwords. */
const passwordStep = ref(false);
const resetCodeMode = computed(
  () => forgotPasswordMode.value && codeRequested.value,
);
const verificationCode = ref<string[]>([]);
const pinInput = useTemplateRef<ComponentPublicInstance>('pinInput');
const accountSearch = ref('');
const accountSearchBox = useTemplateRef<HTMLElement>('accountSearchBox');

/** Drops separators, so `abcd-efgh` counts as 8 characters. */
const normalizeResetCode = (value: unknown): string =>
  (Array.isArray(value) ? value.join('') : String(value ?? ''))
    .replace(/[^a-z0-9]/gi, '')
    .toUpperCase();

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

  if (resetCodeMode.value) {
    const codeSchema = z.object({
      code: z.custom<string[]>(
        (value) => normalizeResetCode(value).length === RESET_CODE_LENGTH,
        { message: t('auth.reset_code_length') },
      ),
    });
    // vee-validate stores errors for fields that aren't rendered, so hidden
    // passwords in the schema would flash as invalid when they show up.
    return passwordStep.value
      ? toTypedSchema(z.intersection(codeSchema, createPasswordResetSchema(t)))
      : toTypedSchema(codeSchema);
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
const form = useForm<Partial<LoginFormValues & ResetCodeFormValues>>({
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
    resetFeedback.value = null;
    codeRequested.value = false;
    passwordStep.value = false;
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
  return props.showInvalid || !!resetFeedback.value || sessionEndedNotice.value;
});

const feedbackType = computed(() => {
  if (resetSuccess.value) return 'positive';
  if (resetFeedback.value === 'requested') return 'info';
  if (resetFeedback.value) return 'negative';
  if (props.showInvalid) return 'negative';
  return 'info';
});

const resetFeedbackText = computed(() => {
  switch (resetFeedback.value) {
    case 'requested':
      return {
        title: t('auth.password_reset_requested_title'),
        description: t('auth.password_reset_requested_description', {
          email: codeRequest.value?.email ?? '',
        }),
      };
    case 'request-failed':
      return {
        title: t('auth.password_reset_error_title'),
        description: t('auth.password_reset_error_description'),
      };
    case 'invalid-code':
      return {
        title: t('auth.invalid_code_title'),
        description: t('auth.reset_code_invalid_description'),
      };
    case 'blocked':
      return {
        title: t('auth.too_many_attempts_title'),
        description: t('auth.reset_code_blocked_description'),
      };
    case 'code-failed':
      return {
        title: t('auth.reset_password_error_title'),
        description: t('auth.reset_code_failed_description'),
      };
    case 'invalid-link':
      return {
        title: t('auth.reset_password_error_title'),
        description: t('auth.reset_password_error_description'),
      };
    case 'link-failed':
      return {
        title: t('auth.reset_password_error_title'),
        description: t('auth.reset_link_failed_description'),
      };
    case 'rate-limited':
      return {
        title: t('auth.too_many_attempts_title'),
        description: t('auth.too_many_attempts_description'),
      };
    case 'success':
      return {
        title: t('auth.password_reset_success_title'),
        description: t('auth.password_reset_success_description'),
      };
    default:
      return null;
  }
});

const feedbackTitle = computed(() => {
  if (resetFeedbackText.value) return resetFeedbackText.value.title;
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
      default:
        return t('auth.general_error_title');
    }
  }
  if (sessionEndedNotice.value) return t('auth.session_ended_title');
  return '';
});

const feedbackDescription = computed(() => {
  if (resetFeedbackText.value) return resetFeedbackText.value.description;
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
  if (resetPasswordMode.value || resetCodeMode.value) {
    return t('auth.reset_password');
  }
  if (forgotPasswordMode.value) return t('auth.forgot_password');
  if (logoutMode.value) return t('auth.logging_out');
  return t('auth.login_title');
});

const cardDescription = computed(() => {
  if (resetSuccess.value) return '';
  if (verifyMode.value && props.mfaMethod.length > 0) {
    return `${t('auth.verify_description')} ${props.mfaMethod}`;
  }
  if (accountMode.value) return t('auth.select_account_description');
  if (resetCodeMode.value && !passwordStep.value) {
    return t('auth.reset_code_description');
  }
  if (resetPasswordMode.value || resetCodeMode.value) {
    return t('auth.reset_password_description');
  }
  if (forgotPasswordMode.value) return t('auth.forgot_password_description');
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
  if (resetPasswordMode.value || resetCodeMode.value) {
    return t('auth.reset_password');
  }
  if (forgotPasswordMode.value) return t('auth.send_reset_code');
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

// The form shows its own message for every failure in the reset flow.
const OWN_ERROR_MESSAGE = { suppressErrorToast: true };

const failureOf = (error: unknown, fallback: ResetFeedback): ResetFeedback =>
  getErrorStatus(error) === 429 ? 'rate-limited' : fallback;

const { now } = useLiveClock(resetCodeMode);
const resendSeconds = computed(() => {
  if (!codeRequest.value) return 0;
  const left = codeRequest.value.sentAt + RESET_CODE_COOLDOWN_MS - now.value;
  return Math.max(0, Math.ceil(left / 1000));
});

const sameEmail = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

const openCodeStep = async () => {
  codeRequested.value = true;
  resetFeedback.value = codeRequestBlocked.value ? 'blocked' : 'requested';
  await clearResetCode();
};

const requestCode = async (email: string) => {
  const last =
    codeRequest.value && sameEmail(codeRequest.value.email, email)
      ? codeRequest.value
      : undefined;

  if (last && Date.now() < last.sentAt + RESET_CODE_COOLDOWN_MS) {
    await openCodeStep();
    return;
  }

  const reusable = codeRequestBlocked.value ? undefined : last;

  resetLoading.value = true;
  try {
    const { requestId } = await userApi.password.beginRestore(
      email,
      reusable?.requestId,
      OWN_ERROR_MESSAGE,
    );
    codeRequest.value = {
      email,
      requestId,
      sentAt: Date.now(),
      failedAttempts: reusable?.failedAttempts ?? 0,
    };
    await openCodeStep();
  } catch (error) {
    geinsLogError('error requesting password reset:', getErrorMessage(error));
    resetFeedback.value = failureOf(error, 'request-failed');
  } finally {
    resetLoading.value = false;
  }
};

const handleForgotPassword = async () => {
  const validation = await form.validate();
  if (!validation.valid) return;

  const values = form.values as ForgotPasswordFormValues;
  await requestCode(values.email || '');
};

const setResetCode = (code: string[]) => {
  // Validate while typing only to clear an error that already shows.
  form.setFieldValue('code', code, !!form.errors.value.code);
  if (normalizeResetCode(code).length === RESET_CODE_LENGTH) openPasswordStep();
};

const resetForm = useTemplateRef<HTMLFormElement>('resetForm');
const openPasswordStep = () => {
  if (passwordStep.value) return;
  passwordStep.value = true;
  if (resetFeedback.value === 'requested') resetFeedback.value = null;
};
const focusNewPassword = () => {
  if (!resetCodeMode.value) return;
  resetForm.value
    ?.querySelector<HTMLInputElement>('input[type="password"]')
    // Scrolling to it would shift the content inside the expanding box.
    ?.focus({ preventScroll: true });
};

const resetCodeInput = useTemplateRef<HTMLElement>('resetCodeInput');
const clearResetCode = async () => {
  form.setFieldValue('code', [], false);
  await nextTick();
  resetCodeInput.value?.querySelector('input')?.focus();
};

// The cells take a pasted code as it is, so a separator would push out its end.
const fillResetCode = (event: Event, code: string) => {
  event.preventDefault();
  event.stopPropagation();
  if (code) setResetCode([...code.slice(0, RESET_CODE_LENGTH)]);
};
const pasteResetCode = (event: ClipboardEvent) =>
  fillResetCode(
    event,
    normalizeResetCode(event.clipboardData?.getData('text')),
  );
// Autofill and some mobile keyboards put the whole code in one cell.
const autofillResetCode = (event: Event) => {
  if (!(event.target instanceof HTMLInputElement)) return;
  const code = normalizeResetCode(event.target.value);
  if (code.length >= RESET_CODE_LENGTH) fillResetCode(event, code);
};
const skipTypedSeparator = (event: Event) => {
  const { data } = event as InputEvent;
  if (data && !normalizeResetCode(data)) event.preventDefault();
};

const resendCode = async () => {
  if (!codeRequest.value) return;
  await requestCode(codeRequest.value.email);
};

const handleResetWithCode = async () => {
  const validation = await form.validate();
  const request = codeRequest.value;
  if (!validation.valid || !request) return;

  resetLoading.value = true;
  try {
    const values = form.values as ResetCodeFormValues;
    await userApi.password.restoreWithCode(
      {
        username: request.email,
        requestId: request.requestId,
        code: normalizeResetCode(values.code),
        newPassword: values.newPassword,
      },
      OWN_ERROR_MESSAGE,
    );
    codeRequest.value = null;
    resetFeedback.value = 'success';
  } catch (error) {
    geinsLogError('error resetting password:', getErrorMessage(error));
    if (getErrorStatus(error) === 404) {
      request.failedAttempts++;
      resetFeedback.value = codeRequestBlocked.value
        ? 'blocked'
        : 'invalid-code';
      await clearResetCode();
    } else {
      resetFeedback.value = failureOf(error, 'code-failed');
    }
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
      OWN_ERROR_MESSAGE,
    );
    resetFeedback.value = 'success';
  } catch (error) {
    geinsLogError('error resetting password:', getErrorMessage(error));
    resetFeedback.value =
      getErrorStatus(error) === 404
        ? 'invalid-link'
        : failureOf(error, 'link-failed');
  } finally {
    resetLoading.value = false;
  }
};

const handleSubmit = () => {
  if (loginMode.value) {
    handleLogin();
  } else if (verifyMode.value) {
    handleVerify();
  } else if (resetCodeMode.value) {
    handleResetWithCode();
  } else if (forgotPasswordMode.value) {
    handleForgotPassword();
  } else if (resetPasswordMode.value) {
    handleResetPassword();
  }
};

const backToLogin = () => {
  verificationCode.value = [];
  resetFeedback.value = null;
  codeRequested.value = false;
  passwordStep.value = false;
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
        <!-- Folds away while the password fields expand, so the card only grows. -->
        <Transition
          :css="passwordStep"
          leave-active-class="transition-[grid-template-rows,opacity] duration-200 ease-out"
          leave-from-class="grid-rows-[1fr]"
          leave-to-class="grid-rows-[0fr] opacity-0"
        >
          <div v-if="feedbackVisible" class="grid">
            <div class="min-h-0 overflow-hidden">
              <Feedback :type="feedbackType" class="mb-4">
                <template #title>
                  {{ feedbackTitle }}
                </template>
                <template #description>
                  {{ feedbackDescription }}
                </template>
                <template v-if="resetSuccess" #actions>
                  <Button variant="secondary" size="sm" @click="backToLogin">
                    {{ $t('auth.go_to_login') }}
                  </Button>
                </template>
              </Feedback>
            </div>
          </div>
        </Transition>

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
          v-else-if="forgotPasswordMode && !resetCodeMode"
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
          v-else-if="resetPasswordMode || resetCodeMode"
          ref="resetForm"
          class="grid gap-4"
          @submit.prevent="handleSubmit"
        >
          <FormField
            v-if="resetCodeMode"
            v-slot="{ componentField }"
            name="code"
          >
            <FormItem>
              <FormLabel>{{ $t('auth.reset_code') }}</FormLabel>
              <div
                ref="resetCodeInput"
                @paste.capture="pasteResetCode"
                @input.capture="autofillResetCode"
                @beforeinput.capture="skipTypedSeparator"
              >
                <FormControl>
                  <PinInput
                    :model-value="componentField.modelValue"
                    placeholder="⚬"
                    :otp="true"
                    :disabled="resetSuccess"
                    @update:model-value="setResetCode"
                  >
                    <PinInputGroup class="w-full">
                      <PinInputSlot
                        v-for="(id, index) in RESET_CODE_LENGTH"
                        :key="id"
                        :index="index"
                        class="w-1/8 uppercase placeholder:font-[family-name:system-ui] sm:h-12 sm:w-1/8"
                      />
                    </PinInputGroup>
                  </PinInput>
                </FormControl>
              </div>
              <FormMessage />
            </FormItem>
          </FormField>

          <Collapsible
            :open="resetPasswordMode || passwordStep"
            :class="{ hidden: !resetPasswordMode && !passwordStep }"
          >
            <!-- The padding keeps the clipping from cutting off focus rings. -->
            <CollapsibleContent class="-m-1">
              <div class="grid gap-4 p-1" @vue:mounted="focusNewPassword">
                <FormField v-slot="{ componentField }" name="newPassword">
                  <FormItem>
                    <FormLabel>{{ $t('new_password') }}</FormLabel>
                    <FormControl>
                      <Input
                        v-bind="componentField"
                        type="password"
                        :disabled="resetSuccess"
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
                        :disabled="resetSuccess"
                        autocomplete="new-password"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                </FormField>

                <Button
                  type="submit"
                  class="h-9 w-full"
                  :loading="resetLoading"
                  :disabled="
                    resetSuccess || (resetCodeMode && codeRequestBlocked)
                  "
                >
                  {{ buttonText }}
                </Button>
              </div>
            </CollapsibleContent>
          </Collapsible>
          <Button
            v-if="resetCodeMode"
            variant="secondary"
            class="h-9 w-full tabular-nums transition-all duration-200"
            :class="{ '-mt-2': passwordStep }"
            :disabled="resetSuccess || resendSeconds > 0 || resetLoading"
            @click="resendCode"
          >
            {{
              resendSeconds > 0
                ? $t('auth.resend_reset_code_in', { seconds: resendSeconds })
                : $t('auth.resend_reset_code')
            }}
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
          :disabled="resetLoading"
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
