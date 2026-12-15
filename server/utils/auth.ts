import { useRuntimeConfig } from 'nitropack/runtime';
import type {
  AuthTokens,
  LoginCredentials,
  AuthResponse,
  TokenSession,
  ApiOptions,
} from '#shared/types';
import { buildQueryString } from '#shared/utils/api-query';
import { resolveAppId } from '#shared/utils/app';
import { AuthApiError, DPOP_PROOF_INVALID } from '#shared/utils/auth-session';
import { log } from '#shared/utils/log';
import { dpopKey, signDpopProof } from './dpop';

const config = useRuntimeConfig();
// A trailing slash would give `//auth`, which fails Geins' check of the
// proof's `htu` against the URL it received.
const API_URL = String(config.public.apiUrl).replace(/\/+$/, '');
const APP_ID = resolveAppId(config.public.appId as string);
const { geinsLog, geinsLogError } = log('server/utils/auth.ts');

const ENDPOINTS = {
  LOGIN: 'auth',
  REFRESH: 'auth/refresh',
  REVOKE: 'auth/revoke',
  VERIFY: 'auth/verify',
};
// A hung refresh must fail as a retryable network error, not run into the
// function timeout.
const REQUEST_TIMEOUT_MS = 10_000;
const STATUS_MESSAGES: Record<number, string> = {
  401: 'Unauthorized',
  403: 'Insufficient permissions',
  404: 'Resource not found',
};

interface CallOptions {
  /** Sent as a Bearer token. */
  token?: string;
  query?: ApiOptions<string>;
  /**
   * Sign a DPoP proof, which binds the refresh token Geins issues to this
   * deployment's key. A refresh names its token, for the proof's `rth`.
   */
  dpop?: true | { refreshToken: string };
}

/** `code` and `detail` of a problem body (RFC 9457), if it is one. */
const readProblem = async (
  response: Response,
): Promise<{ code?: string; detail?: string }> => {
  try {
    const body: unknown = await response.json();
    if (!body || typeof body !== 'object') return {};
    const { code, detail } = body as Record<string, unknown>;
    return {
      code: typeof code === 'string' ? code : undefined,
      detail: typeof detail === 'string' ? detail : undefined,
    };
  } catch {
    return {};
  }
};

/**
 * Utility functions for authentication.
 */
export const auth = () => {
  /**
   * Calls the API with the specified parameters.
   *
   * @template T - The expected response type.
   * @param {string} path - The endpoint path, such as `auth/refresh`.
   * @param {string} method - The HTTP method (e.g., 'GET', 'POST').
   * @param {object} [data] - The request payload.
   * @param {CallOptions} [options] - Bearer token, query, and whether to sign a DPoP proof.
   * @returns {Promise<T>} The response data.
   * @throws {AuthApiError} With the HTTP status and the problem's `code` and `detail` for a non-OK response, or status `0` for a network failure or timeout.
   */
  const callAPI = async <T>(
    path: string,
    method: string,
    data?: object,
    { token, query, dpop }: CallOptions = {},
  ): Promise<T> => {
    const endpoint = `${API_URL}/${path}`;
    const headers: HeadersInit = {
      'content-type': 'application/json',
      'x-app': APP_ID,
    };
    if (token) {
      headers['authorization'] = `Bearer ${token}`;
    }
    if (dpop) {
      headers['dpop'] = await signDpopProof(await dpopKey(), {
        htm: method,
        htu: endpoint,
        refreshToken: dpop === true ? undefined : dpop.refreshToken,
      });
    }
    let response: Response;
    try {
      response = await fetch(
        query ? `${endpoint}${buildQueryString(query)}` : endpoint,
        {
          method,
          headers,
          body: data ? JSON.stringify(data) : undefined,
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        },
      );
    } catch (error) {
      throw new AuthApiError(0, `Request to ${path} failed`, { cause: error });
    }

    if (response.status === 204) {
      return undefined as T;
    }
    if (response.ok) {
      return response.json();
    }

    const { code, detail } = await readProblem(response);
    if (code === DPOP_PROOF_INVALID) {
      // Studio's bug or clock, not the user's: `detail` names the failed rule
      // and never quotes the proof.
      geinsLogError(`Geins refused the DPoP proof on ${path}: ${detail}`);
    }
    throw new AuthApiError(
      response.status,
      STATUS_MESSAGES[response.status] ??
        `Request to ${path} failed with ${response.status}`,
      { code, detail },
    );
  };

  /**
   * Logs in a user with the provided credentials.
   *
   * @param {LoginCredentials} credentials - The user's login credentials.
   * @returns {Promise<AuthResponse>} The session data.
   */
  const login = async (
    credentials: LoginCredentials,
  ): Promise<AuthResponse> => {
    const creds = {
      username: credentials.username,
      password: credentials.password,
    };
    return callAPI<AuthResponse>(ENDPOINTS.LOGIN, 'POST', creds, {
      dpop: true,
    });
  };

  /**
   * Refreshes the session using the provided refresh token. A token bound to
   * this deployment's key isn't rotated: the response has no `refreshToken`.
   *
   * @param {string} [refreshToken] - The refresh token.
   * @param {string} [accountKey] - Scopes the access token to this account, so its size doesn't grow with the user's accounts. Without it, a user in more than 8 accounts gets a token with no account claims.
   * @returns {Promise<AuthResponse>} The new tokens.
   * @throws {AuthApiError} 401 when there is no refresh token, else as `callAPI`: `403` `account_not_allowed` for an account the user isn't in.
   */
  const refresh = async (
    refreshToken?: string,
    accountKey?: string,
  ): Promise<AuthResponse> => {
    geinsLog('refreshing token');
    if (!refreshToken) {
      throw new AuthApiError(401, 'Missing refresh token');
    }
    // The proof's `rth` covers the refresh token only, not the account.
    return callAPI<AuthResponse>(
      ENDPOINTS.REFRESH,
      'POST',
      accountKey ? { refreshToken, accountKey } : { refreshToken },
      { dpop: { refreshToken } },
    );
  };

  /**
   * Revokes a refresh token, so it can't be refreshed again. Geins answers
   * `204` whether the token was valid, unknown, revoked or expired. Access
   * tokens it already issued stay valid until their `exp`. No DPoP proof:
   * Geins ignores one here, and sign-out must work even when proofs fail.
   *
   * @param {string} refreshToken - The session's latest refresh token: revoking one that was already exchanged doesn't touch the token it was exchanged for.
   * @throws {AuthApiError} As `callAPI`: `400` for a blank token, `503` when Geins couldn't revoke it, `404` where the endpoint isn't deployed.
   */
  const revoke = async (refreshToken: string): Promise<void> => {
    await callAPI<undefined>(ENDPOINTS.REVOKE, 'POST', { refreshToken });
  };

  /**
   * Verifies the two-factor authentication (MFA) credentials.
   *
   * @param {LoginCredentials} credentials - The MFA login credentials.
   * @returns {Promise<AuthResponse>} The verified user auth response.
   * @throws Will throw an error if `loginToken` or `mfaCode` is missing from `credentials`.
   */
  const verify = async (tokens: AuthTokens): Promise<AuthResponse> => {
    if (!tokens.loginToken || !tokens.mfaCode) {
      throw new Error('Missing MFA credentials');
    }

    // For an MFA user, this proof binds the refresh token: `auth` issues none.
    return callAPI<AuthResponse>(ENDPOINTS.VERIFY, 'POST', tokens, {
      dpop: true,
    });
  };

  /**
   * Checks if the token is expired.
   *
   * @param {number} [exp] - The expiration time in seconds.
   * @returns {boolean} True if the token is expired, false otherwise.
   */
  const isExpired = (exp?: number): boolean => {
    if (!exp) {
      return false;
    }
    exp = exp * 1000;
    return Date.now() > exp;
  };

  /**
   * Checks if the token is about to expire soon.
   *
   * @param {number} [exp] - The expiration time in seconds.
   * @param {number} [threshold=300000] - The threshold in milliseconds, default is 300000 (5 minutes).
   * @returns {boolean} True if the token is about to expire soon, false otherwise.
   */
  const expiresSoon = (exp?: number, threshold: number = 300000): boolean => {
    if (!exp) {
      return false;
    }
    exp = exp * 1000;
    return Date.now() + threshold > exp;
  };

  /**
   * Determines if the token should be refreshed.
   *
   * @param {TokenSession} session - The session token.
   * @returns {boolean} True if the token should be refreshed, false otherwise.
   */
  const shouldRefresh = (session: TokenSession): boolean => {
    return !!(
      session.isAuthenticated &&
      (isExpired(session.tokenExpires) || expiresSoon(session.tokenExpires))
    );
  };

  return {
    login,
    refresh,
    revoke,
    verify,
    isExpired,
    expiresSoon,
    shouldRefresh,
  };
};
