// @vitest-environment node
/* eslint-disable import/order, import/first */
import { describe, it, expect, vi } from 'vitest';

const SECRET = Array.from({ length: 32 }, (_, i) =>
  i.toString(16).padStart(2, '0'),
).join('');
const { deriveSecret } = vi.hoisted(() => ({ deriveSecret: vi.fn() }));
vi.mock('nuxt/server', () => ({ deriveSecret }));

import { createHash, createPublicKey } from 'node:crypto';
import { decodeProtectedHeader, importJWK, jwtVerify } from 'jose';
import {
  dpopKey,
  dpopKeyFromSecret,
  p256JwkFromSecret,
  signDpopProof,
} from '../utils/dpop';

const claims = { htm: 'POST', htu: 'https://geins.test/v2/auth' };

describe('DPoP key derivation', () => {
  // Pinned: Geins binds refresh tokens to this key's thumbprint, so a change in
  // the derivation signs every bound session out. Don't update these values
  // unless that's the intent.
  it('derives the pinned P-256 key and thumbprint', async () => {
    expect(p256JwkFromSecret(SECRET)).toEqual({
      kty: 'EC',
      crv: 'P-256',
      x: 'exeBQNYEsCpPFzSjhDV1fMWnBYMu8cZxuBuicQk2pP8',
      y: 'FcEoaEuhfAFlqWYARltL53rvGY8qG865qjF-OnC9Cb0',
      d: '72TM1tgSIpOtFRYmQQ_dzyqE5rJdTh_OC2L_cES77NA',
    });
    expect((await dpopKeyFromSecret(SECRET)).thumbprint).toBe(
      'sKSaSFqsZrAQsw7ZZPjNDabjDscH6j2iNfIJdrRm1U0',
    );
  });

  it('publishes the public point of its private key, without d', async () => {
    const key = await dpopKeyFromSecret(SECRET);
    expect(createPublicKey(key.privateKey).export({ format: 'jwk' })).toEqual(
      key.publicJwk,
    );
    expect(key.publicJwk).not.toHaveProperty('d');
  });

  it('derives another key from another secret', () => {
    expect(p256JwkFromSecret('ff'.repeat(32)).d).not.toBe(
      p256JwkFromSecret(SECRET).d,
    );
  });

  it("derives from deriveSecret('geins-dpop') once per instance", async () => {
    deriveSecret.mockResolvedValue(SECRET);
    const [a, b] = await Promise.all([dpopKey(), dpopKey()]);
    expect(a).toBe(b);
    expect(a.thumbprint).toBe('sKSaSFqsZrAQsw7ZZPjNDabjDscH6j2iNfIJdrRm1U0');
    expect(deriveSecret).toHaveBeenCalledExactlyOnceWith('geins-dpop');
  });
});

describe('signDpopProof', () => {
  it('signs an ES256 dpop+jwt that verifies with the public key in its header', async () => {
    const key = await dpopKeyFromSecret(SECRET);
    const proof = await signDpopProof(key, claims);

    const header = decodeProtectedHeader(proof);
    expect(header).toEqual({
      alg: 'ES256',
      typ: 'dpop+jwt',
      jwk: key.publicJwk,
    });
    const { payload } = await jwtVerify(
      proof,
      await importJWK(header.jwk!, 'ES256'),
      { typ: 'dpop+jwt', algorithms: ['ES256'] },
    );
    expect(payload).toMatchObject(claims);
    expect(Math.abs(payload.iat! - Date.now() / 1000)).toBeLessThan(5);
    expect(payload.jti).toEqual(expect.any(String));
    expect(payload.jti!.length).toBeLessThanOrEqual(64);
    expect(payload).not.toHaveProperty('rth');
  });

  it('gives every proof its own jti', async () => {
    const key = await dpopKeyFromSecret(SECRET);
    const publicKey = await importJWK(key.publicJwk, 'ES256');
    const jti = async () =>
      (await jwtVerify(await signDpopProof(key, claims), publicKey)).payload
        .jti;
    expect(await jti()).not.toBe(await jti());
  });

  it("binds a refresh proof to its token with rth, the token's base64url SHA-256", async () => {
    const key = await dpopKeyFromSecret(SECRET);
    const proof = await signDpopProof(key, {
      ...claims,
      refreshToken: 'refresh-1',
    });
    const { payload } = await jwtVerify(
      proof,
      await importJWK(key.publicJwk, 'ES256'),
    );
    expect(payload.rth).toBe(
      createHash('sha256').update('refresh-1').digest('base64url'),
    );
  });
});
