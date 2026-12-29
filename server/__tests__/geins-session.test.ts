// @vitest-environment node
/* eslint-disable import/order, import/first */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { geinsAuth } = vi.hoisted(() => ({
  geinsAuth: {
    login: vi.fn(),
    verify: vi.fn(),
    refresh: vi.fn(),
    // As in server/utils/auth.ts: expired, or expiring within 5 minutes.
    shouldRefresh: (s: { isAuthenticated?: boolean; tokenExpires?: number }) =>
      !!s.isAuthenticated &&
      !!s.tokenExpires &&
      Date.now() + 300_000 > s.tokenExpires * 1000,
  },
}));
vi.mock('nuxt/server', () => ({ deriveSecret: async () => 'a'.repeat(64) }));
vi.mock('#shared/utils/log', () => ({
  log: () => ({
    geinsLog: vi.fn(),
    geinsLogWarn: vi.fn(),
    geinsLogError: vi.fn(),
  }),
}));
vi.mock('../utils/auth', () => ({ auth: () => geinsAuth }));

import { defineEventHandler, readBody } from 'h3';
import { AuthApiError } from '#shared/utils/auth-session';
import {
  SESSION_MAX_AGE_S,
  forceRefreshSession,
  refreshSessionIfDue,
  selectAccount,
  sessionMaxAge,
  toClientSession,
} from '../utils/geins-session';
import { tokenAllowsAccount } from '../utils/geins-token';
import {
  readSealedSession,
  writeSealedSession,
  type GeinsSession,
} from '../utils/sealed-session';
import { createTestServer, fakeJwt, nowSeconds } from './session-test-utils';

const accessToken = (expiresIn: number, accounts: string[] = ['account-1']) =>
  fakeJwt({ exp: nowSeconds() + expiresIn, 'geins:accountkey': accounts });

const expiryOf = (token: string): number =>
  JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()).exp;

const signedIn = (token: string, accountKey = 'account-1'): GeinsSession => ({
  user: {},
  accountKey,
  tokenExpires: expiryOf(token),
  secure: { accessToken: token, refreshToken: 'refresh-1' },
});

let onSessionRead: (() => void) | undefined;

const server = () =>
  createTestServer({
    '/seed': defineEventHandler(async (event) => {
      await writeSealedSession(event, await readBody(event), SESSION_MAX_AGE_S);
      return { ok: true };
    }),
    // What the API proxy reads: the cookie as it is.
    '/proxy': defineEventHandler(async (event) => {
      const session = await readSealedSession(event);
      return {
        accessToken: session.secure?.accessToken,
        accountKey: session.accountKey,
      };
    }),
    '/session': defineEventHandler(async (event) => {
      // Cached on the event, so `refreshSessionIfDue` reads the same session.
      await readSealedSession(event);
      onSessionRead?.();
      return toClientSession(await refreshSessionIfDue(event));
    }),
    '/refresh': defineEventHandler(async (event) =>
      toClientSession(await forceRefreshSession(event, await readBody(event))),
    ),
    '/account': defineEventHandler(async (event) =>
      toClientSession(
        await selectAccount(event, (await readBody(event)).accountKey),
      ),
    ),
  });

const seeded = async (session: GeinsSession) => {
  const test = server();
  await test.request('/seed', { method: 'POST', body: session });
  return test;
};

beforeEach(() => {
  vi.clearAllMocks();
  onSessionRead = undefined;
});

describe('tokenAllowsAccount', () => {
  it('allows an account the token lists', () => {
    expect(tokenAllowsAccount(accessToken(60, ['a', 'b']), 'b')).toBe(true);
    expect(tokenAllowsAccount(fakeJwt({ 'geins:accountkey': 'a' }), 'a')).toBe(
      true,
    );
  });

  it('refuses an account the token does not list', () => {
    expect(tokenAllowsAccount(accessToken(60, ['a']), 'b')).toBe(false);
    expect(
      tokenAllowsAccount(fakeJwt({ 'geins:role': ['a:Admin'] }), 'a'),
    ).toBe(false);
  });

  it('allows a Super Admin any account', () => {
    expect(
      tokenAllowsAccount(fakeJwt({ 'geins:role': ['Super Admin'] }), 'any'),
    ).toBe(true);
    expect(
      tokenAllowsAccount(fakeJwt({ 'geins:role': 'Super Admin' }), 'any'),
    ).toBe(true);
  });

  it('refuses a token it cannot decode, or an empty key', () => {
    expect(tokenAllowsAccount('not-a-jwt', 'a')).toBe(false);
    expect(tokenAllowsAccount(accessToken(60, ['']), '')).toBe(false);
  });
});

describe('toClientSession', () => {
  it('never carries a token', () => {
    const client = toClientSession({
      ...signedIn(accessToken(3600)),
      sessionExpiresAt: nowSeconds() + 86_400,
      mfa: { method: 'email' },
      secure: { accessToken: 'a', refreshToken: 'r', loginToken: 'l' },
    });
    expect(JSON.stringify(client)).not.toMatch(/"(a|r|l)"/);
    expect(Object.keys(client).sort()).toEqual(
      [
        'accountKey',
        'isAuthenticated',
        'mfaActive',
        'mfaMethod',
        'sessionExpiresAt',
        'tokenExpires',
      ].sort(),
    );
  });

  it('carries the session cap, a date and not a secret', () => {
    const sessionExpiresAt = nowSeconds() + 86_400;
    expect(
      toClientSession({ ...signedIn(accessToken(3600)), sessionExpiresAt }),
    ).toMatchObject({ isAuthenticated: true, sessionExpiresAt });
    expect(
      toClientSession(signedIn(accessToken(3600))).sessionExpiresAt,
    ).toBeUndefined();
  });

  it('is unauthenticated mid-MFA and after RefreshTokenInvalid', () => {
    expect(toClientSession({ mfa: { method: 'sms' } })).toMatchObject({
      isAuthenticated: false,
      mfaActive: true,
      mfaMethod: 'sms',
    });
    expect(toClientSession({ error: 'RefreshTokenInvalid' })).toMatchObject({
      isAuthenticated: false,
      error: 'RefreshTokenInvalid',
    });
  });
});

describe('refreshSessionIfDue', () => {
  it("doesn't refresh a token that isn't due", async () => {
    const { request } = await seeded(signedIn(accessToken(3600)));
    await request('/session');
    expect(geinsAuth.refresh).not.toHaveBeenCalled();
  });

  it('refreshes once for parallel calls in one instance', async () => {
    const fresh = accessToken(3600);
    let resolve!: (value: unknown) => void;
    geinsAuth.refresh.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const { request } = await seeded(signedIn(accessToken(60)));
    // Release the refresh only once every request has read the cookie: a
    // fixed delay let a slow CI run finish it before the last ones joined.
    const parallel = 8;
    let reads = 0;
    const allRead = new Promise<void>((done) => {
      onSessionRead = () => {
        if (++reads === parallel) done();
      };
    });
    const calls = Array.from({ length: parallel }, () => request('/session'));
    await allRead;
    // From the read to joining the refresh in flight is microtasks only.
    await new Promise((r) => setTimeout(r, 0));
    resolve({ accessToken: fresh, refreshToken: 'refresh-2' });
    const responses = await Promise.all(calls);

    expect(geinsAuth.refresh).toHaveBeenCalledTimes(1);
    expect(geinsAuth.refresh).toHaveBeenCalledWith('refresh-1', 'account-1');
    for (const response of responses) {
      expect(response.body.tokenExpires).toBe(expiryOf(fresh));
      expect(
        response.setCookies.some((c) => c.startsWith('geins-session.0')),
      ).toBe(true);
    }
  });

  it('keeps the account the new token still allows', async () => {
    geinsAuth.refresh.mockResolvedValue({ accessToken: accessToken(3600) });
    const { request } = await seeded(signedIn(accessToken(60)));
    expect((await request('/session')).body.accountKey).toBe('account-1');
  });

  it('refreshes without an account until one is picked', async () => {
    geinsAuth.refresh.mockResolvedValue({ accessToken: accessToken(3600) });
    const { request } = await seeded({
      ...signedIn(accessToken(60)),
      accountKey: undefined,
    });
    await request('/session');
    expect(geinsAuth.refresh).toHaveBeenCalledWith('refresh-1', undefined);
  });

  it("doesn't share a refresh in flight with one for another account", async () => {
    let resolve!: (value: unknown) => void;
    geinsAuth.refresh.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const { request } = await seeded(signedIn(accessToken(60)));
    const calls = [
      request('/session'),
      request('/account', {
        method: 'POST',
        body: { accountKey: 'account-2' },
      }),
    ];
    await vi.waitFor(() => expect(geinsAuth.refresh).toHaveBeenCalledTimes(2));
    resolve({ accessToken: accessToken(3600, ['account-1', 'account-2']) });
    await Promise.all(calls);
    expect(geinsAuth.refresh.mock.calls).toEqual(
      expect.arrayContaining([
        ['refresh-1', 'account-1'],
        ['refresh-1', 'account-2'],
      ]),
    );
  });

  describe('when the user was removed from the account', () => {
    const notAllowed = () =>
      new AuthApiError(403, 'Insufficient permissions', {
        code: 'account_not_allowed',
      });

    it('refreshes again without it and asks for an account, not a login', async () => {
      const unscoped = accessToken(3600, []);
      geinsAuth.refresh
        .mockRejectedValueOnce(notAllowed())
        .mockResolvedValueOnce({ accessToken: unscoped });
      const { request } = await seeded(signedIn(accessToken(60)));
      const { body } = await request('/session');
      expect(body).toMatchObject({ isAuthenticated: true });
      expect(body.accountKey).toBeUndefined();
      expect(body.error).toBeUndefined();
      expect(geinsAuth.refresh.mock.calls).toEqual([
        ['refresh-1', 'account-1'],
        ['refresh-1', undefined],
      ]);
      expect((await request('/proxy')).body).toEqual({ accessToken: unscoped });
    });

    it('drops the account even when the refresh without it fails', async () => {
      geinsAuth.refresh
        .mockRejectedValueOnce(notAllowed())
        .mockRejectedValueOnce(new AuthApiError(503, 'Down'));
      const due = accessToken(60);
      const { request } = await seeded(signedIn(due));
      const { body } = await request('/session');
      expect(body).toMatchObject({
        isAuthenticated: true,
        error: 'RefreshFailed',
      });
      expect(body.accountKey).toBeUndefined();
      expect((await request('/proxy')).body).toEqual({ accessToken: due });
    });

    it('still signs out when the refresh token is dead too', async () => {
      geinsAuth.refresh
        .mockRejectedValueOnce(notAllowed())
        .mockRejectedValueOnce(
          new AuthApiError(403, 'Rejected', { code: 'refresh_token_invalid' }),
        );
      const { request } = await seeded(signedIn(accessToken(60)));
      expect((await request('/session')).body).toMatchObject({
        isAuthenticated: false,
        error: 'RefreshTokenInvalid',
      });
    });
  });

  it('drops an account the refreshed token no longer allows', async () => {
    geinsAuth.refresh.mockResolvedValue({
      accessToken: accessToken(3600, ['account-2']),
      refreshToken: 'refresh-2',
    });
    const { request } = await seeded(signedIn(accessToken(60)));
    const { body } = await request('/session');
    expect(body.isAuthenticated).toBe(true);
    expect(body.accountKey).toBeUndefined();
    expect((await request('/proxy')).body.accountKey).toBeUndefined();
  });

  describe('when the refresh fails', () => {
    it('writes RefreshTokenInvalid from the session route and drops the tokens', async () => {
      geinsAuth.refresh.mockRejectedValue(new AuthApiError(401, 'Rejected'));
      const { request } = await seeded(signedIn(accessToken(60)));
      expect((await request('/session')).body).toEqual({
        isAuthenticated: false,
        mfaActive: false,
        error: 'RefreshTokenInvalid',
      });
      geinsAuth.refresh.mockClear();
      const after = await request('/proxy');
      expect(after.body.accessToken).toBeUndefined();
      expect(geinsAuth.refresh).not.toHaveBeenCalled();
    });

    it('signs out on a 403 without retrying it', async () => {
      geinsAuth.refresh.mockRejectedValue(
        new AuthApiError(403, 'Insufficient permissions'),
      );
      const { request } = await seeded(signedIn(accessToken(60)));
      expect((await request('/session')).body).toMatchObject({
        isAuthenticated: false,
        error: 'RefreshTokenInvalid',
      });
      expect(geinsAuth.refresh).toHaveBeenCalledOnce();
    });

    it('keeps the tokens on a transient failure', async () => {
      geinsAuth.refresh.mockRejectedValue(new AuthApiError(503, 'Down'));
      const due = accessToken(60);
      const { request } = await seeded(signedIn(due));
      expect((await request('/session')).body).toMatchObject({
        isAuthenticated: true,
        error: 'RefreshFailed',
      });
      expect((await request('/proxy')).body.accessToken).toBe(due);
    });

    it('keeps the tokens when Geins refuses the DPoP proof', async () => {
      geinsAuth.refresh.mockRejectedValue(
        new AuthApiError(400, 'Rejected', { code: 'dpop_proof_invalid' }),
      );
      const due = accessToken(60);
      const { request } = await seeded(signedIn(due));
      expect((await request('/session')).body).toMatchObject({
        isAuthenticated: true,
        error: 'RefreshFailed',
      });
      expect((await request('/proxy')).body.accessToken).toBe(due);
    });
  });

  describe('with a DPoP-bound refresh token', () => {
    const inDays = (days: number) => nowSeconds() + days * 24 * 60 * 60;
    const maxAgeOf = (setCookies: string[]) =>
      Number(/Max-Age=(\d+)/i.exec(setCookies[0] ?? '')?.[1]);

    it('keeps refreshing with the same token, which Geins no longer rotates', async () => {
      const { request } = await seeded(signedIn(accessToken(60)));
      geinsAuth.refresh.mockResolvedValueOnce({ accessToken: accessToken(60) });
      await request('/session');
      geinsAuth.refresh.mockResolvedValueOnce({
        accessToken: accessToken(3600),
      });
      expect((await request('/session')).body.isAuthenticated).toBe(true);
      expect(geinsAuth.refresh.mock.calls).toEqual([
        ['refresh-1', 'account-1'],
        ['refresh-1', 'account-1'],
      ]);
    });

    it("stores the session's cap, and the cookie never outlives it", async () => {
      const cap = inDays(2);
      geinsAuth.refresh.mockResolvedValue({
        accessToken: accessToken(3600),
        sessionExpiresAt: new Date(cap * 1000).toISOString(),
      });
      const { request } = await seeded(signedIn(accessToken(60)));
      const { setCookies } = await request('/session');
      expect(maxAgeOf(setCookies)).toBeLessThanOrEqual(cap - nowSeconds());
      expect(maxAgeOf(setCookies)).toBeGreaterThan(cap - nowSeconds() - 5);
    });

    it('refuses a refresh past the cap without asking Geins', async () => {
      const { request } = await seeded({
        ...signedIn(accessToken(60)),
        sessionExpiresAt: nowSeconds() - 1,
      });
      expect((await request('/session')).body).toEqual({
        isAuthenticated: false,
        mfaActive: false,
        error: 'RefreshTokenInvalid',
      });
      expect(geinsAuth.refresh).not.toHaveBeenCalled();
      expect((await request('/proxy')).body.accessToken).toBeUndefined();
    });

    it('refreshes before the cap', async () => {
      geinsAuth.refresh.mockResolvedValue({ accessToken: accessToken(3600) });
      const { request } = await seeded({
        ...signedIn(accessToken(60)),
        sessionExpiresAt: inDays(1),
      });
      expect((await request('/session')).body.isAuthenticated).toBe(true);
      expect(geinsAuth.refresh).toHaveBeenCalledOnce();
    });
  });
});

describe('sessionMaxAge', () => {
  const now = 1_000_000_000_000;
  const nowS = now / 1000;

  it('is 7 days without a cap, or with one further away', () => {
    expect(sessionMaxAge({}, now)).toBe(SESSION_MAX_AGE_S);
    expect(
      sessionMaxAge({ sessionExpiresAt: nowS + SESSION_MAX_AGE_S + 60 }, now),
    ).toBe(SESSION_MAX_AGE_S);
  });

  it('ends at the cap, and never at 0, which a seal reads as no expiry', () => {
    expect(sessionMaxAge({ sessionExpiresAt: nowS + 3600 }, now)).toBe(3600);
    expect(sessionMaxAge({ sessionExpiresAt: nowS - 60 }, now)).toBe(1);
  });
});

describe('forceRefreshSession', () => {
  it('refreshes the rejected token even before it is due', async () => {
    const current = signedIn(accessToken(3600));
    const fresh = accessToken(3500);
    geinsAuth.refresh.mockResolvedValue({ accessToken: fresh });
    const { request } = await seeded(current);
    const response = await request('/refresh', {
      method: 'POST',
      body: { rejectedTokenExpires: current.tokenExpires },
    });
    expect(geinsAuth.refresh).toHaveBeenCalledTimes(1);
    expect(response.body.tokenExpires).not.toBe(current.tokenExpires);
  });

  it('refreshes a due token once, even when that refresh fails', async () => {
    geinsAuth.refresh.mockRejectedValue(new AuthApiError(503, 'Down'));
    const current = signedIn(accessToken(60));
    const { request } = await seeded(current);
    const response = await request('/refresh', {
      method: 'POST',
      body: { rejectedTokenExpires: current.tokenExpires },
    });
    expect(geinsAuth.refresh).toHaveBeenCalledTimes(1);
    expect(response.body.error).toBe('RefreshFailed');
  });

  it("doesn't refresh a token another tab already rotated", async () => {
    const current = signedIn(accessToken(3600));
    const { request } = await seeded(current);
    const response = await request('/refresh', {
      method: 'POST',
      body: { rejectedTokenExpires: current.tokenExpires! - 100 },
    });
    expect(geinsAuth.refresh).not.toHaveBeenCalled();
    expect(response.body.tokenExpires).toBe(current.tokenExpires);
  });
});
