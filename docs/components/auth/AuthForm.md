# `AuthForm`

`AuthForm` is the multi-mode authentication card used by every page under `/auth/*` — login, MFA verify, account selection, forgot password, reset password, and logout. One component, six modes, switched via the `mode` prop.

## Features

- Six modes via `AuthFormMode`: `login`, `verify`, `account`, `forgot-password`, `reset-password`, `logout`
- Per-mode validation schemas (vee-validate + zod) — auto-resets when `mode` changes
- Auto-focuses the email field on the login mode
- Built-in PIN input for the 6-digit MFA code (focuses the first box each time the step opens, auto-submits on complete)
- Account picker list when the user belongs to multiple accounts, with a search by name above it for more than 5 accounts, focused when the step opens
- Owns the password-reset flow internally, see [Password reset](#password-reset)
- Surfaces errors via [`Feedback`](/components/Feedback) with mode-specific titles and descriptions
- "Back to login" button on every non-login mode

## Usage

This is mounted from the `/auth/*` pages — the page owns the `mode` state and reacts to events:

```vue
<script setup lang="ts">
import type { AuthFormMode, LoginCredentials } from '#shared/types';

const mode = ref<AuthFormMode>('login');
const loading = ref(false);
const showInvalid = ref(false);
const accounts = ref<AuthAccounts[]>([]);

const onLogin = async (credentials: LoginCredentials) => {
  /* ... */
};
const onVerify = async (code: string) => {
  /* ... */
};
const onSetAccount = async (accountKey: string) => {
  /* ... */
};
</script>

<template>
  <AuthForm
    :mode="mode"
    :loading="loading"
    :show-invalid="showInvalid"
    :accounts="accounts"
    @login="onLogin"
    @verify="onVerify"
    @set-account="onSetAccount"
    @set-mode="(m) => (mode = m)"
  />
</template>
```

## Password reset

`forgot-password` mode has two steps, both inside the component:

1. The user enters their email. `userApi.password.beginRestore` asks for a code, and the form keeps the `requestId` from the answer.
2. The user enters the 8-character code from the email. Once it's filled in, the password fields expand into view (`Collapsible`). The API has no way to check the code on its own, so code, password and `requestId` are sent together through `userApi.password.restoreWithCode`. A pasted code may have spaces or hyphens.

No URL is sent, so it works on any Studio host. Rules that come from the API:

- **"Send a new code" waits 75 seconds.** The API emails a user at most once a minute and answers `200` also when it sends nothing. Leaving the step and asking again for the same email within that time returns to the code step without a new request, since a new `requestId` wouldn't fit the code already sent.
- **A new code reuses the `requestId`**, so the codes in both emails work. After 5 wrong codes the API blocks that `requestId`, and the next request leaves it out. Until then the form is disabled and asks the user to get a new code.
- **A wrong, expired or used code** gets the same `404`, and one message.

`reset-password` mode completes a reset from an emailed link (`token`). Studio no longer asks for links; the mode stays until the API drops them.

After a reset, the form stays visible but disabled under the success banner.

Every failure shows in the banner, so these calls pass `suppressErrorToast`.

## Props

### `mode`

```ts
mode: AuthFormMode; // 'login' | 'verify' | 'account' | 'forgot-password' | 'reset-password' | 'logout'
```

Drives which form/UI is rendered.

### `loading`

```ts
loading?: boolean
```

Spinner state on the primary button (login, verify, account list).

- **Default:** `false`

### `showInvalid`

```ts
showInvalid?: boolean
```

Triggers the negative feedback banner with mode-specific copy. Set after a failed login or verify.

- **Default:** `false`

### `rateLimited`

```ts
rateLimited?: boolean
```

With `showInvalid`, the banner says to wait instead: the auth service answered `429` (too many attempts).

- **Default:** `false`

### `unavailable`

```ts
unavailable?: boolean
```

With `showInvalid`, the banner says something went wrong instead of blaming the credentials or the code: the auth route answered `5xx` or didn't answer. That includes a DPoP proof Geins refused, which Studio's auth route answers with `502` (see [DPoP-bound refresh tokens](/concepts/authentication#dpop-bound-refresh-tokens)).

- **Default:** `false`

### `sessionEnded`

```ts
sessionEnded?: boolean
```

In login mode, an info banner says the session has ended and asks the user to log in again, unless `showInvalid` shows an error. The login page sets it from `reason=session-ended`, which Studio passes when it signs the user out close to the session cap (see [DPoP-bound refresh tokens](/concepts/authentication#dpop-bound-refresh-tokens)).

- **Default:** `false`

### `accountNotAllowed`

```ts
accountNotAllowed?: boolean
```

With `showInvalid`, in the account step, the banner says the user has no access to the account they picked: `POST /api/auth/account` answered `403`, since they are no longer in it. The login page reloads the account list alongside.

- **Default:** `false`

### `mfaMethod`

```ts
mfaMethod?: string
```

Method name (e.g. `'email'`) shown after the verify description.

- **Default:** `''`

### `accounts`

```ts
accounts?: AuthAccounts[]
```

List shown in `account` and `logout` modes. In `account` mode, more than 5 accounts adds a search field that filters the list by name, ignoring case; a search without matches shows "No accounts found".

### `token`

```ts
token?: string
```

Token from an emailed reset link — passed through to `userApi.password.restore`.

## Events

### `login`

```ts
(credentials: LoginCredentials): void
```

Emitted on login submit with `{ username, password, rememberMe }`.

### `verify`

```ts
(code: string): void
```

Emitted when the 6-digit PIN is complete or the user clicks Verify.

### `set-account`

```ts
(accountKey: string): void
```

Emitted when the user picks an account from the list.

### `set-mode`

```ts
(mode: AuthFormMode): void
```

Emitted by internal links/buttons (forgot password, back to login, internal error recovery). Parent should update its `mode` state.

## Dependencies

- shadcn-vue `Collapsible`, `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `Button`, `Input`, `PinInput`, `PinInputGroup`, `PinInputSlot`, `InputGroup`, `InputGroupInput`, `InputGroupAddon`, `Form` family
- [`Feedback`](/components/Feedback) — error/success banner
- vee-validate + zod, [`useGeinsRepository`](/composables/useGeinsRepository) (`userApi.password`), [`useGeinsLog`](/composables/useGeinsLog)
