# Account & Auth Domain

> Authentication, user management, and merchant account configuration.
> For system architecture, see `ARCHITECTURE.md`. For app-level routing, see `APP.md`.

---

## Purpose

The Account & Auth domain handles everything related to identity and merchant configuration. It spans both client and server: authentication flows (login, MFA, password reset), user profile management, and the merchant account context (channels, currencies, languages) that all other domains depend on.

## Key Concepts

**Multi-layered auth flow** — The Geins tokens never reach the browser. Authentication involves these layers:

1. **Middleware** (`auth.global.ts`) — Route guard redirecting unauthenticated users to `/auth/login?redirect=…` (the requested path, encoded whole; `loginUrl` in `shared/utils/login-redirect.ts`). After login, the login page goes there only if `safeRedirect` accepts it as an in-app path, else to `/`
2. **Auth routes** (`server/api/auth/`) — `login`, `verify` (the MFA login token stays in the session), `account` (a refresh for the picked account, so the access token carries that account only; `403` for an account the user isn't in, `401` for a dead refresh token, `502` when Geins fails), `logout`, `session` (the client's view, no tokens) and `refresh` (forced, after a `401`). Geins errors map to `401`/`429`/`502` (`auth-route-error.ts`)
3. **Sealed session** (`server/utils/sealed-session.ts`, `geins-session.ts`) — The tokens live in an `iron-webcrypto`-sealed value keyed by `deriveSecret` from `NUXT_APP_SECRET`, split over up to 3 httpOnly `SameSite=Lax` cookies (`geins-session.0…2`). Only the session and `account` routes refresh, which the client calls under its Web Lock: `session` when the token is due (`refreshSessionIfDue`), `refresh` after a `401` (`forceRefreshSession`), `account` to pick one (`selectAccount`), once per refresh token and account per server instance. Every refresh sends the session's `accountKey`. Each writes the outcome: `RefreshTokenInvalid` with the tokens dropped on any 4xx but 408/429 (Geins answers a dead refresh token with 403, never retried), `RefreshFailed` with the token kept on 5xx, 408, 429, network errors and timeouts. A `403` `account_not_allowed` (removed from the account) refreshes again without the account and clears it, so the user picks one again. The API proxy reads the cookie as it is and never refreshes. Decisions live in `shared/utils/auth-session.ts`
4. **Server utility** (`server/utils/auth.ts`) — Direct API calls to Geins auth endpoints (login, refresh with an optional `accountKey`, verify); throws `AuthApiError` (HTTP status, or `0` for network/timeout, and the problem body's `code`)
5. **API proxy** (`server/api/[...].ts`) — Sends the session's token as `authorization` and its account as `x-account-key`, never the browser's; refuses Geins' own `auth` endpoints. The CSRF guard (`server/middleware/csrf.ts`) refuses a state-changing `/api` call without `x-geins-csrf` from the same origin
6. **Plugin** (`geins-api.ts`) — `$geinsApi` fetch instance; refreshes a due token before each request through `useGeinsAuth().refresh` (one refresh in flight per tab, one at a time across tabs via the Web Lock `geins-auth-refresh`). A `401` to the token the tab holds (known by its `tokenExpires`), expired or rejected, forces a refresh (`useGeinsAuth().forceRefresh`) and retries once; a `401` to the retry logs out. Decisions live in `shared/utils/auth-recovery.ts` ([When the API rejects a token](/concepts/authentication#when-the-api-rejects-a-token)). A `502`, `503` or `504` to a `GET` or `HEAD` is retried once after a second; mutations never retry, since a `504` can follow a write the API already did (`shouldRetryTransient` in `shared/utils/api-retry.ts`)
7. **Composable** (`useGeinsAuth`) — Client-side auth state in `useState('geins-session')`: `session` (no tokens), `isAuthenticated`, `login()`, `verify()`, `setAccount()`, `logout()`
8. **Plugin** (`auth-state.ts`) — Reads the session before the route middleware runs. Cross-tab sync via `BroadcastChannel('geins-auth')`, carrying signals only (`session-changed`, `signed-out`); each tab re-reads its own session from the shared cookie. Also the proactive refresh (every 60s while the tab is visible, and when it becomes visible; never from a hidden tab), and the deliberate logout, after one re-check of a `RefreshTokenInvalid` session, or on load or tab-visible when the session cap is less than 8 hours away ([DPoP-bound refresh tokens](/concepts/authentication#dpop-bound-refresh-tokens))

**Multi-account support** — Users can belong to multiple merchant accounts (`AuthAccounts[]`). After login, if `accounts.length > 1`, the user selects an account. The selected `accountKey` is passed to all subsequent API calls, and the access token is scoped to it: Geins puts one account's claims in it, so it stays under 1 KB however many accounts the user is in. Picking an account the user is no longer in says "No access to this account" and reloads the list.

**MFA** — Supported via `mfaRequired` / `mfaMethod` on `AuthResponse`. The `AuthForm` component switches to `verify` mode when MFA is triggered.

**Password reset** — By an emailed 8-character code, entered in the Studio the user started from. Studio sends no URL, so it works on any host, self-hosted ones included. `/auth/reset-password?token=…` still completes links from the older flow. See [AuthForm](/components/auth/AuthForm#password-reset).

**Account store** — `useAccountStore` caches merchant-level data (channels, currencies, languages) and persists user preferences (`currentChannelId`, `currentCurrency`, `currentLanguage`) in cookies. Initialized by the `geins-global.ts` plugin on session start. On logout the plugin resets it and the products store. A refresh keeps the last session until the new one arrives, so it never counts as a logout.

**User store** — `useUserStore` loads the signed-in user from `user/me` (with accounts) through `$geinsApi` — the session carries no profile. `geins-global.ts` awaits `init()` at boot and resets it on logout; the login page loads it for account selection. A transient failure is retried in the background and never signs out; until the user loads, the sidebar shows a skeleton, never "N/A". It derives display properties (`userInitials`, `userName`, `userEmail`, `userAccounts`) and provides role/permission checks (`hasAnyRole`, `hasAnyPermission` — currently TODO stubs).

## API Shape

| Endpoint                 | Method  | Purpose                           |
| ------------------------ | ------- | --------------------------------- |
| `/user`                  | CRUD    | User management (admin)           |
| `/user/me`               | GET/PUT | Current user profile              |
| `/user/me/password`      | POST    | Password change                   |
| `/user/password/restore` | POST    | Email a password reset code       |
| `/user/password`         | POST    | Complete reset with code or token |
| `/account`               | GET     | Merchant account details          |
| `/account/channel/list`  | GET     | Available channels                |
| `/account/currency/list` | GET     | Available currencies              |
| `/account/language/list` | GET     | Available languages               |

**User types** — `ApiUserType` is either `'api'` (service account) or `'personal'` (human user).

**Profile vs User** — `UserProfile` is a subset of `User` without `roles`, `apiUserType`, or `error`. The `/me` endpoints use the profile subset.

## Contracts (Cross-Domain Usage)

| Type                            | Used By     | Purpose                                                   |
| ------------------------------- | ----------- | --------------------------------------------------------- |
| `Channel`, `Market`, `Currency` | All domains | Scoping products, prices, and quotations                  |
| `Account`                       | All domains | Merchant context (`accountKey`, `defaultCurrency`)        |
| `User`                          | Orders      | Author info for quotation messages and status transitions |
| `Session`                       | Plugins     | The client session: sign-in state, account, token expiry  |

## Dependencies

- **Depends on**: None (foundational domain alongside Products)
- **Depended on by**: All other domains (authentication, merchant context, user identity)

## Key Files

| Layer        | Path                                                                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Types        | `shared/types/Auth.ts`, `shared/types/Account.ts`                                                                                    |
| Repositories | `app/utils/repositories/user.ts`, `app/utils/repositories/global.ts`                                                                 |
| Stores       | `app/stores/account.ts`, `app/stores/user.ts`                                                                                        |
| Composables  | `useGeinsAuth.ts`, `useGeinsApi.ts`                                                                                                  |
| Plugins      | `geins-api.ts`, `auth-state.ts`, `geins-global.ts`, `error-handler.ts`                                                               |
| Server       | `server/api/auth/*`, `server/utils/{sealed-session,geins-session,geins-token,auth,auth-route-error}.ts`, `server/middleware/csrf.ts` |
| Components   | `app/components/auth/AuthForm.vue`                                                                                                   |
| Pages        | `app/pages/auth/login.vue`, `logout.vue`, `reset-password.vue`, `app/pages/account/profile/index.vue`                                |

## Decision Log

**2024-07-02: NextAuth.js for authentication**
`@sidebase/nuxt-auth` (authjs provider → next-auth, `CredentialsProvider`) bridges to the Geins auth API, chosen to leave room for GitHub/Google login. It did **not** keep secrets off the client: `/api/auth/session` returns both Geins tokens to browser JS, and the API proxy takes the access token from a request header. Superseded by the 2026-11-05 entry.

**2024-07-03: Six-layer auth architecture**
Each layer has a single responsibility (route guard → server handler → server utility → fetch plugin → composable → cross-tab sync). This separation makes each layer independently testable and replaceable.

**2025-03-01: Cookie-persisted account preferences**
`currentChannelId`, `currentCurrency`, and `currentLanguage` are stored in cookies so they survive page reloads and new tabs without requiring an API call.

**2026-10-30: Cross-tab signals, not sessions**
Tabs used to broadcast the whole session (access and refresh tokens) and receivers re-signed in with it through `authorize`; an empty or unauthenticated broadcast logged out every tab, so one tab's transient failure logged out all of them. Tabs share the session cookie, so they now send `session-changed` / `signed-out` and each re-reads its own session.

**2026-10-30: Session holds tokens only; user loaded client-side**
The `session` callback used to call `user/me` on every `/api/auth/session` (the user was never stored in the token) and threw on failure, which wiped the cookie. Now the callbacks are pure and never throw, and `useUserStore` loads the user via `$geinsApi`. Keeps the JWT cookie small (staff users have long account lists) and the name fresh after a profile edit.

**2026-11-05: Tokens stay server-side in a sealed, chunked session cookie**
Decided in STU-475; built in STU-493 (CSRF guard) and STU-494 (sealed session, with a one-time migration of next-auth cookies so nobody is logged out at deploy, removed in STU-525 once those had expired). `@sidebase/nuxt-auth` + `next-auth` give way to a session of our own, with no auth library. The Geins tokens live only in a session sealed with `iron-webcrypto`, keyed by Nuxt's `deriveSecret`, and split across httpOnly, `SameSite=Lax` cookies of under 4 KB each. The API proxy sets `authorization` and `x-account-key` from that session, and the session the browser reads holds no tokens. Why:

- No sidebase release lifts its `next-auth ~4.21.1` pin, so the critical `next-auth`/`next` advisories can't be patched.
- next-auth's `getToken` is read-only, so the proxy couldn't refresh.
- The password → MFA → account login fits plain server routes better than a Credentials provider.
- A non-admin's access token grows with every account (account keys, per-account roles and ACL claims), so one 4 KB cookie isn't enough. This rules out `nuxt-auth-utils`, which only offers a single-cookie session.

What follows from it:

- State-changing `/api` calls need a CSRF guard: a custom header plus a same-origin check.
- Account switching goes through a server route that checks the key against the token's own account claims.
- The proxy refreshes at most once per instance and never writes a failed refresh into the cookie. (Superseded 2026-11-17: the proxy no longer refreshes.)
- At most 3 cookie chunks (~11.4 KB), to stay well under Node's 16 KB request-header limit with the other cookies and headers. A server-side session store is the next step if tokens outgrow that.
- Logout revokes the refresh token with Geins (best-effort, waits at most 3 s), then drops the cookie. An access token already issued stays valid until its `exp` (60 min then; 15 min in prod since 2026-11-16). See [Authentication](/concepts/authentication#authentication-flow).

**2026-11-17: Only the session routes refresh, under the client's Web Lock**
Since the backend's 2026-11-16 auth release, Geins refuses a second concurrent redemption of the same refresh token with `403`, answers a failed check of its own with `503`, and access tokens last 15 minutes in prod. The client's lock serializes its own session reads, but not a refresh the API proxy ran on another instance: when the session route lost that race, its `RefreshTokenInvalid` cookie could land last and log the user out. Now the proxy sends the stored token as it is and never writes the session; an expired token comes back `401`, and `$geinsApi` force-refreshes under the lock and retries once. The `account` route doesn't refresh either, and the client calls it under the lock, since it rewrites the cookie it read. The `403` retry on refresh is gone: a `403` now always means a dead token, and the retry only delayed the losing response. See [Refresh Flow](/concepts/authentication#refresh-flow).

**2026-11-19: No refresh, and no poll, from a hidden tab**
A QA user was logged out after a lunch break: a hidden tab's 60-second check refreshed while the Mac woke briefly (Power Nap), Geins rotated the single-use refresh token, and the machine slept again before the browser stored the response. The next refresh sent the revoked token and got `403`. With 15-minute access tokens a tab refreshes four times as often as before, so a lost response is that much likelier. Now the proactive check skips a hidden tab, and `usePollWhile` pauses every poll there, since any request from a hidden tab refreshes a due token first. The tab refreshes once it is visible again, or before its next request. Making a lost refresh response recoverable is the backend's half (PLA-1168). See [Refresh Flow](/concepts/authentication#refresh-flow).

**2026-12-15: The access token carries the picked account only**
A Geins access token carried claims for every account the user is in, about 200 to 470 bytes each, and Geins dropped them all past 8 accounts (PLA-1107), so those users could sign in but not open an account. Geins now scopes a token to one account when `auth/refresh` gets an `accountKey`. Picking or switching an account is a refresh for it (the `account` route no longer only checks the token's claims), and every later refresh sends the account, so the token stays scoped. Sign-in sends none: the account isn't known yet, and a wrong one on `auth/verify` spends the MFA code. A user removed from the account gets `403` `account_not_allowed`, which spends nothing, so the session refreshes without the account and the user picks again instead of being logged out. Once this is on prod, Platform can lift the 8-account limit. See [Authentication Flow](/concepts/authentication#authentication-flow).
