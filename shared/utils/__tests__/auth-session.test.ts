// @vitest-environment node
import { describe, it, expect } from 'vitest';
import type { TokenSession } from '#shared/types';
import {
  AuthApiError,
  SESSION_CAP_REAUTH_WINDOW_MS,
  isAccountNotAllowed,
  isPastSessionCap,
  sessionEndsWithin,
  shouldForceRefresh,
  toEpochSeconds,
  tokenAfterRefresh,
  tokenAfterRefreshError,
} from '../auth-session';

const encode = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');
const fakeJwt = (payload: { exp: number; iat: number }) =>
  `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;

const authenticatedToken: TokenSession = {
  isAuthenticated: true,
  accessToken: fakeJwt({ exp: 2000, iat: 1000 }),
  refreshToken: 'refresh-1',
  accountKey: 'account-1',
  tokenExpires: 2000,
  refreshedAt: 1000,
  mfaActive: false,
};

describe('tokenAfterRefreshError', () => {
  it.each([500, 502, 503, 504])('keeps the session on a %i', (status) => {
    const next = tokenAfterRefreshError(
      authenticatedToken,
      new AuthApiError(status, 'Server error'),
    );

    expect(next).toEqual({ ...authenticatedToken, error: 'RefreshFailed' });
  });

  it('keeps the session on a network error or timeout', () => {
    const next = tokenAfterRefreshError(
      authenticatedToken,
      new AuthApiError(0, 'Request failed', { cause: new Error('ETIMEDOUT') }),
    );

    expect(next.accessToken).toBe(authenticatedToken.accessToken);
    expect(next.isAuthenticated).toBe(true);
    expect(next.error).toBe('RefreshFailed');
  });

  it.each([0, 408, 429])('keeps the session on a %i', (status) => {
    const next = tokenAfterRefreshError(
      authenticatedToken,
      new AuthApiError(status, 'Try again'),
    );

    expect(next.error).toBe('RefreshFailed');
    expect(next.isAuthenticated).toBe(true);
    expect(next.refreshToken).toBe('refresh-1');
  });

  it('keeps the session on an error without a status', () => {
    const next = tokenAfterRefreshError(authenticatedToken, new Error('boom'));

    expect(next.error).toBe('RefreshFailed');
    expect(next.isAuthenticated).toBe(true);
  });

  it.each([400, 401, 403, 404])(
    'marks the refresh token invalid and drops the tokens on a %i',
    (status) => {
      const next = tokenAfterRefreshError(
        authenticatedToken,
        new AuthApiError(status, 'Rejected'),
      );

      expect(next).toEqual({
        isAuthenticated: false,
        error: 'RefreshTokenInvalid',
      });
      expect(next).not.toHaveProperty('refreshToken');
    },
  );

  // Regression: keeping the token on this 403 left a session that looked
  // signed in, 401'd every API call and retried the refresh forever.
  it('signs out when an expired refresh token is answered with 403', () => {
    const next = tokenAfterRefreshError(
      authenticatedToken,
      new AuthApiError(403, 'Insufficient permissions'),
    );

    expect(next).toEqual({
      isAuthenticated: false,
      error: 'RefreshTokenInvalid',
    });
  });
});

describe('tokenAfterRefresh', () => {
  it('takes the new tokens, keeps the account and clears the error', () => {
    const accessToken = fakeJwt({ exp: 5000, iat: 4000 });
    const next = tokenAfterRefresh(
      { ...authenticatedToken, error: 'RefreshFailed' },
      { accessToken, refreshToken: 'refresh-2' },
    );

    expect(next).toEqual({
      isAuthenticated: true,
      accessToken,
      refreshToken: 'refresh-2',
      accountKey: 'account-1',
      tokenExpires: 5000,
      refreshedAt: 4000,
      mfaActive: false,
    });
  });

  // A DPoP-bound token isn't rotated: its refresh returns no refresh token.
  it('keeps the old refresh token when none is returned', () => {
    const next = tokenAfterRefresh(authenticatedToken, {
      accessToken: fakeJwt({ exp: 5000, iat: 4000 }),
    });

    expect(next.refreshToken).toBe('refresh-1');
  });

  it("takes the session's cap from the response, or keeps the one it had", () => {
    const accessToken = fakeJwt({ exp: 5000, iat: 4000 });
    expect(
      tokenAfterRefresh(authenticatedToken, {
        accessToken,
        sessionExpiresAt: '2026-12-31T12:00:00+00:00',
      }).sessionExpiresAt,
    ).toBe(Date.parse('2026-12-31T12:00:00Z') / 1000);
    expect(
      tokenAfterRefresh(
        { ...authenticatedToken, sessionExpiresAt: 9000 },
        { accessToken },
      ).sessionExpiresAt,
    ).toBe(9000);
  });

  it('turns a malformed access token into a retryable failure', () => {
    let thrown: unknown;
    try {
      tokenAfterRefresh(authenticatedToken, { accessToken: 'not-a-jwt' });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeDefined();
    expect(tokenAfterRefreshError(authenticatedToken, thrown)).toEqual({
      ...authenticatedToken,
      error: 'RefreshFailed',
    });
  });

  it('throws a retryable error when no access token comes back', () => {
    let thrown: unknown;
    try {
      tokenAfterRefresh(authenticatedToken, {});
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(AuthApiError);
    expect(tokenAfterRefreshError(authenticatedToken, thrown).error).toBe(
      'RefreshFailed',
    );
  });
});

describe('a refused DPoP proof', () => {
  it('keeps the session: the proof is checked before the token', () => {
    const next = tokenAfterRefreshError(
      authenticatedToken,
      new AuthApiError(400, 'Rejected', {
        code: 'dpop_proof_invalid',
        detail: 'The iat claim is missing or outside the accepted window.',
      }),
    );

    expect(next).toEqual({ ...authenticatedToken, error: 'RefreshFailed' });
  });

  it('still ends the session on a dead token', () => {
    const next = tokenAfterRefreshError(
      authenticatedToken,
      new AuthApiError(403, 'Rejected', { code: 'refresh_token_invalid' }),
    );

    expect(next.error).toBe('RefreshTokenInvalid');
  });
});

describe('an account the user is not in', () => {
  const notAllowed = new AuthApiError(403, 'Rejected', {
    code: 'account_not_allowed',
  });

  it('keeps the tokens and drops the account, so the user picks again', () => {
    expect(tokenAfterRefreshError(authenticatedToken, notAllowed)).toEqual({
      ...authenticatedToken,
      accountKey: undefined,
      error: 'RefreshFailed',
    });
  });

  it('is told apart from a dead token by its code, not its status', () => {
    expect(isAccountNotAllowed(notAllowed)).toBe(true);
    expect(
      isAccountNotAllowed(
        new AuthApiError(403, 'Rejected', { code: 'refresh_token_invalid' }),
      ),
    ).toBe(false);
    expect(isAccountNotAllowed(new AuthApiError(403, 'Rejected'))).toBe(false);
  });
});

describe('isPastSessionCap', () => {
  it('is past the cap from sessionExpiresAt on', () => {
    expect(isPastSessionCap({ sessionExpiresAt: 1000 }, 999_999)).toBe(false);
    expect(isPastSessionCap({ sessionExpiresAt: 1000 }, 1_000_000)).toBe(true);
  });

  it('has no cap without sessionExpiresAt', () => {
    expect(isPastSessionCap({}, Number.MAX_SAFE_INTEGER)).toBe(false);
  });
});

describe('sessionEndsWithin', () => {
  const capMs = 1_000_000_000;
  const session = { sessionExpiresAt: capMs / 1000 };
  const windowMs = SESSION_CAP_REAUTH_WINDOW_MS;

  it('uses an 8 hour window by default', () => {
    expect(windowMs).toBe(8 * 60 * 60 * 1000);
  });

  it('ends within the window when the cap is closer than that', () => {
    expect(sessionEndsWithin(session, windowMs, capMs - windowMs + 1)).toBe(
      true,
    );
    expect(sessionEndsWithin(session, windowMs, capMs - 60_000)).toBe(true);
  });

  it('ends within the window exactly at its edge', () => {
    expect(sessionEndsWithin(session, windowMs, capMs - windowMs)).toBe(true);
  });

  it("doesn't end within the window when the cap is further away", () => {
    expect(sessionEndsWithin(session, windowMs, capMs - windowMs - 1)).toBe(
      false,
    );
  });

  it('ends within any window once past the cap', () => {
    expect(sessionEndsWithin(session, windowMs, capMs + 1)).toBe(true);
  });

  it('never ends without sessionExpiresAt', () => {
    expect(sessionEndsWithin({}, windowMs, Number.MAX_SAFE_INTEGER)).toBe(
      false,
    );
  });
});

describe('toEpochSeconds', () => {
  it.each([
    ['2026-12-31T12:00:00.000Z', Date.parse('2026-12-31T12:00:00Z') / 1000],
    ['2026-12-31T13:00:00+01:00', Date.parse('2026-12-31T12:00:00Z') / 1000],
    [undefined, undefined],
    ['', undefined],
    ['not a date', undefined],
  ])('reads %s as %s', (iso, seconds) => {
    expect(toEpochSeconds(iso)).toBe(seconds);
  });
});

describe('shouldForceRefresh', () => {
  const forceRefresh = {
    rejectedTokenExpires: authenticatedToken.tokenExpires,
  };

  it('forces a refresh of the rejected token', () => {
    expect(shouldForceRefresh(authenticatedToken, forceRefresh)).toBe(true);
  });

  it("doesn't refresh a token another tab already rotated", () => {
    expect(
      shouldForceRefresh(authenticatedToken, { rejectedTokenExpires: 1500 }),
    ).toBe(false);
  });

  it.each([
    ['no body', undefined],
    ['other data', { accountKey: 'account-2' }],
    ['no expiry', { rejectedTokenExpires: undefined }],
    ['an expiry that is not a number', { rejectedTokenExpires: '2000' }],
  ])("doesn't refresh on %s", (_, body) => {
    expect(shouldForceRefresh(authenticatedToken, body)).toBe(false);
  });

  it("doesn't refresh a session without tokens", () => {
    expect(
      shouldForceRefresh(
        { isAuthenticated: false, error: 'RefreshTokenInvalid' },
        { rejectedTokenExpires: undefined },
      ),
    ).toBe(false);
  });
});
