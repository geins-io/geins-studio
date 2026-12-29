// @vitest-environment node
import { createHash } from 'node:crypto';
import { decodeJwt, decodeProtectedHeader, importJWK, jwtVerify } from 'jose';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthApiError } from '#shared/utils/auth-session';

const { logger } = vi.hoisted(() => ({
  logger: { geinsLog: vi.fn(), geinsLogError: vi.fn() },
}));
vi.mock('nitropack/runtime', () => ({
  useRuntimeConfig: () => ({
    // The trailing slash must not reach the URL or the proof's `htu`.
    public: { apiUrl: 'https://geins.test/v2/', appId: 'studio' },
  }),
}));
vi.mock('nuxt/server', () => ({ deriveSecret: async () => 'ab'.repeat(32) }));
vi.mock('#shared/utils/log', () => ({ log: () => logger }));
const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

const { auth } = await import('../utils/auth');

const json = (body: object, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const sent = (call = 0) => {
  const [url, init] = fetchMock.mock.calls[call]!;
  return { url, init, headers: new Headers(init?.headers) };
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.clearAllMocks();
});

describe('DPoP proofs', () => {
  const signIns = [
    [
      'auth',
      () => auth().login({ username: 'user@example.com', password: 'secret' }),
    ],
    [
      'auth/verify',
      () => auth().verify({ loginToken: 'login-1', mfaCode: '123456' }),
    ],
    ['auth/refresh', () => auth().refresh('refresh-1')],
  ] as const;

  it.each(signIns)(
    'signs a proof for %s with the exact URL called',
    async (path, call) => {
      fetchMock.mockResolvedValue(json({ accessToken: 'access' }));
      await call();
      const { url, init, headers } = sent();
      expect(url).toBe(`https://geins.test/v2/${path}`);
      const proof = headers.get('dpop');
      expect(proof).toEqual(expect.any(String));
      const { jwk } = decodeProtectedHeader(proof!);
      const { payload } = await jwtVerify(
        proof!,
        await importJWK(jwk!, 'ES256'),
        {
          typ: 'dpop+jwt',
        },
      );
      expect(payload).toMatchObject({ htm: init?.method, htu: url });
    },
  );

  it('binds the refresh proof to its token with rth, and only that one', async () => {
    fetchMock.mockImplementation(async () => json({ accessToken: 'access' }));
    await auth().refresh('refresh-1');
    await auth().login({ username: 'user@example.com', password: 'secret' });
    const rth = (call: number) =>
      decodeJwt(sent(call).headers.get('dpop')!).rth;
    expect(rth(0)).toBe(
      createHash('sha256').update('refresh-1').digest('base64url'),
    );
    expect(rth(1)).toBeUndefined();
  });

  it('sends the account with the refresh, and keeps the proof of a plain one', async () => {
    fetchMock.mockImplementation(async () => json({ accessToken: 'access' }));
    await auth().refresh('refresh-1', 'account-1');
    await auth().refresh('refresh-1');
    const body = (call: number) => JSON.parse(String(sent(call).init?.body));
    const proof = (call: number) => decodeJwt(sent(call).headers.get('dpop')!);
    expect(body(0)).toEqual({
      refreshToken: 'refresh-1',
      accountKey: 'account-1',
    });
    expect(body(1)).toEqual({ refreshToken: 'refresh-1' });
    expect(sent(0).url).toBe(sent(1).url);
    expect(proof(0)).toMatchObject({
      htu: proof(1).htu,
      rth: proof(1).rth,
    });
  });

  it('sends no proof to auth/revoke', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await auth().revoke('refresh-1');
    expect(sent().headers.has('dpop')).toBe(false);
  });

  it('throws a refused proof with its code and detail, and logs the rule it broke', async () => {
    fetchMock.mockResolvedValue(
      json(
        {
          title: 'Invalid DPoP proof.',
          status: 400,
          code: 'dpop_proof_invalid',
          detail: 'The htu claim does not match the URL of the request.',
        },
        400,
      ),
    );
    const error = await auth()
      .refresh('refresh-1')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AuthApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'dpop_proof_invalid',
      detail: 'The htu claim does not match the URL of the request.',
    });
    expect(logger.geinsLogError).toHaveBeenCalledWith(
      expect.stringContaining('The htu claim does not match'),
    );
    expect(String(logger.geinsLogError.mock.calls)).not.toContain('refresh-1');
  });

  it('reads the code of any problem, without logging it', async () => {
    fetchMock.mockResolvedValue(
      json({ status: 403, code: 'refresh_token_invalid' }, 403),
    );
    const error = await auth()
      .refresh('refresh-1')
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 403, code: 'refresh_token_invalid' });
    expect(logger.geinsLogError).not.toHaveBeenCalled();
  });
});

describe('auth().revoke', () => {
  it('posts the refresh token to auth/revoke and accepts an empty 204', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(auth().revoke('refresh-1')).resolves.toBeUndefined();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://geins.test/v2/auth/revoke');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      refreshToken: 'refresh-1',
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([400, 404, 500, 503])(
    'throws the status Geins answers (%i)',
    async (status) => {
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify({ title: 'Revoke failed.' }), { status }),
      );
      const error = await auth()
        .revoke('refresh-1')
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(AuthApiError);
      expect((error as AuthApiError).status).toBe(status);
      expect((error as AuthApiError).message).not.toContain('refresh-1');
    },
  );

  it('throws status 0 on a network failure', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    const error = await auth()
      .revoke('refresh-1')
      .catch((e: unknown) => e);
    expect((error as AuthApiError).status).toBe(0);
  });

  it('reads a body that is not JSON as no problem', async () => {
    fetchMock.mockResolvedValue(new Response('Bad gateway', { status: 502 }));
    const error = await auth()
      .revoke('refresh-1')
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 502, code: undefined });
  });
});
