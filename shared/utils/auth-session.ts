import { jwtDecode } from 'jwt-decode';
import type {
  AuthResponse,
  ForceRefreshRequest,
  Session,
  TokenSession,
} from '#shared/types';

/** The `code` Geins answers a malformed or expired DPoP proof with (`400`). */
export const DPOP_PROOF_INVALID = 'dpop_proof_invalid';
/**
 * The `code` Geins answers a refresh for an account the user isn't in with
 * (`403`). It writes nothing, so the refresh token still works.
 */
export const ACCOUNT_NOT_ALLOWED = 'account_not_allowed';

export interface AuthApiErrorOptions extends ErrorOptions {
  /** The problem body's stable `code`, such as `refresh_token_invalid`. */
  code?: string;
  /** The problem body's `detail`. Not safe to log for every code. */
  detail?: string;
}

/**
 * Error from a server-side call to a Geins auth endpoint. `status` is the HTTP
 * status, or `0` when no response came back (network failure or timeout).
 */
export class AuthApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly detail?: string;

  constructor(status: number, message: string, options?: AuthApiErrorOptions) {
    super(message, options);
    this.name = 'AuthApiError';
    this.status = status;
    this.code = options?.code;
    this.detail = options?.detail;
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

const getErrorStatus = (error: unknown): number | undefined => {
  if (error && typeof error === 'object' && 'status' in error) {
    return typeof error.status === 'number' ? error.status : undefined;
  }
  return undefined;
};

const getErrorCode = (error: unknown): string | undefined => {
  if (error && typeof error === 'object' && 'code' in error) {
    return typeof error.code === 'string' ? error.code : undefined;
  }
  return undefined;
};

/** Geins refused the account, not the refresh token. */
export const isAccountNotAllowed = (error: unknown): boolean =>
  getErrorCode(error) === ACCOUNT_NOT_ALLOWED;

/** An ISO date from Geins as epoch seconds, or `undefined` if absent or invalid. */
export const toEpochSeconds = (iso: string | undefined): number | undefined => {
  if (!iso) return undefined;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? undefined : Math.floor(ms / 1000);
};

/**
 * Whether a session has reached the absolute cap Geins gave it
 * (`sessionExpiresAt`, only for DPoP-bound tokens). Geins refuses such a
 * refresh itself; this saves the call and backs it up.
 */
export const isPastSessionCap = (
  token: Pick<TokenSession, 'sessionExpiresAt'>,
  nowMs: number = Date.now(),
): boolean =>
  token.sessionExpiresAt !== undefined &&
  nowMs >= token.sessionExpiresAt * 1000;

/** How close to its cap a session is when Studio asks to sign in again. */
export const SESSION_CAP_REAUTH_WINDOW_MS = 8 * 60 * 60 * 1000;

/**
 * Whether a session reaches its cap (`sessionExpiresAt`) within `windowMs`.
 * Always `false` without a cap: a token that isn't DPoP-bound never ends.
 */
export const sessionEndsWithin = (
  session: Pick<Session, 'sessionExpiresAt'>,
  windowMs: number = SESSION_CAP_REAUTH_WINDOW_MS,
  nowMs: number = Date.now(),
): boolean =>
  session.sessionExpiresAt !== undefined &&
  nowMs + windowMs >= session.sessionExpiresAt * 1000;

/**
 * The token after a successful refresh: new tokens and expiry, same account,
 * and no `error`. A DPoP-bound refresh returns no refresh token, since the old
 * one stays valid: it's kept. Throws `AuthApiError` (a `RefreshFailed`) when
 * the response carries no usable access token.
 */
export const tokenAfterRefresh = (
  token: TokenSession,
  response: AuthResponse,
): TokenSession => {
  if (!response.accessToken) {
    throw new AuthApiError(502, 'Refresh response has no access token');
  }
  const { exp, iat } = jwtDecode(response.accessToken);
  return {
    isAuthenticated: true,
    accessToken: response.accessToken,
    refreshToken: response.refreshToken ?? token.refreshToken,
    accountKey: token.accountKey,
    tokenExpires: Number(exp),
    refreshedAt: Number(iat),
    sessionExpiresAt:
      toEpochSeconds(response.sessionExpiresAt) ?? token.sessionExpiresAt,
    mfaActive: false,
  };
};

// 4xx statuses that mean "try again later", not "this token is dead".
const RETRYABLE_CLIENT_STATUSES = new Set([408, 429]);

const isRefreshRejected = (status: number | undefined): boolean =>
  status !== undefined &&
  status >= 400 &&
  status < 500 &&
  !RETRYABLE_CLIENT_STATUSES.has(status);

/**
 * The token to keep after a failed refresh. Never throws: a throw while reading
 * the session must never turn a Geins hiccup into a logout.
 *
 * - Any 4xx but 408 and 429: Geins rejected the refresh token. Drop the tokens
 *   and flag `RefreshTokenInvalid`; the client re-checks once, then logs out.
 *   Geins answers a dead refresh token (expired, revoked, or already redeemed
 *   by a concurrent refresh) with 403, not 401, and a failed check on its own
 *   side with 503, so a 403 is final and never retried.
 * - Anything else (5xx, 408, 429, network, timeout): keep the token, flag
 *   `RefreshFailed`, and let the next session fetch retry. So does a `400`
 *   `dpop_proof_invalid`: Geins checks the proof before the token, so it's
 *   Studio's bug or clock, never a dead token.
 * - A `403` `account_not_allowed`: the user left the account, and the token
 *   still works. Keep it, but drop the account, so the retry refreshes
 *   without it and the user picks an account again.
 */
export const tokenAfterRefreshError = <T extends TokenSession>(
  token: T,
  error: unknown,
): TokenSession => {
  if (isAccountNotAllowed(error)) {
    return { ...token, accountKey: undefined, error: 'RefreshFailed' };
  }
  if (
    isRefreshRejected(getErrorStatus(error)) &&
    getErrorCode(error) !== DPOP_PROOF_INVALID
  ) {
    return { isAuthenticated: false, error: 'RefreshTokenInvalid' };
  }
  return { ...token, error: 'RefreshFailed' };
};

const isForceRefreshRequest = (body: unknown): body is ForceRefreshRequest =>
  !!body &&
  typeof body === 'object' &&
  'rejectedTokenExpires' in body &&
  typeof body.rejectedTokenExpires === 'number';

/**
 * Whether a forced refresh of `token` should run now. The client asks for one
 * after the API answered 401 to a token that hasn't expired, which a plain
 * session read wouldn't refresh. Only while the stored token is still the
 * rejected one (the client knows it by its `tokenExpires`): if another tab
 * already rotated it, refreshing again would revoke that tab's new token.
 */
export const shouldForceRefresh = (
  token: TokenSession,
  request: unknown,
): boolean =>
  isForceRefreshRequest(request) &&
  !!token.isAuthenticated &&
  !!token.accessToken &&
  request.rejectedTokenExpires === token.tokenExpires;
