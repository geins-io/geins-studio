import {
  createECDH,
  createHash,
  createPrivateKey,
  hkdfSync,
  randomUUID,
  type KeyObject,
} from 'node:crypto';
import { calculateJwkThumbprint, SignJWT, type JWK } from 'jose';
import { deriveSecret } from 'nuxt/server';

// Geins binds a refresh token to the thumbprint of this key (RFC 9449). The key
// type and the derivation below are permanent: any change gives another
// thumbprint, and every bound session signs out. The test vector pins them.

/** The order `n` of the P-256 group. */
const P256_ORDER =
  0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
// 8 bytes past the scalar's 32 make the bias of the reduction negligible.
const SEED_BYTES = 40;
const SEED_INFO = 'geins-dpop:p256-scalar';

export interface DpopKey {
  privateKey: KeyObject;
  /** The public half, as a proof's `jwk` header carries it. */
  publicJwk: JWK;
  /** RFC 7638 SHA-256 thumbprint: public, and what Geins stores per token. */
  thumbprint: string;
}

const base64url = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString('base64url');

/**
 * The ES256 private JWK for a hex secret (`deriveSecret('geins-dpop')`): 40
 * bytes of HKDF-SHA256, as an integer mod (n − 1), plus 1 for the scalar `d`.
 * The public point comes from `node:crypto`, since WebCrypto refuses a
 * private JWK without `x` and `y`.
 */
export const p256JwkFromSecret = (secretHex: string): JWK => {
  const seed = Buffer.from(
    hkdfSync(
      'sha256',
      Buffer.from(secretHex, 'hex'),
      new Uint8Array(0),
      SEED_INFO,
      SEED_BYTES,
    ),
  );
  const scalar = (BigInt(`0x${seed.toString('hex')}`) % (P256_ORDER - 1n)) + 1n;
  const d = Buffer.from(scalar.toString(16).padStart(64, '0'), 'hex');
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(d);
  const point = ecdh.getPublicKey(); // 0x04 ‖ x ‖ y
  return {
    kty: 'EC',
    crv: 'P-256',
    x: base64url(point.subarray(1, 33)),
    y: base64url(point.subarray(33, 65)),
    d: base64url(d),
  };
};

export const dpopKeyFromSecret = async (
  secretHex: string,
): Promise<DpopKey> => {
  const jwk = p256JwkFromSecret(secretHex);
  const publicJwk: JWK = { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y };
  return {
    privateKey: createPrivateKey({ key: jwk, format: 'jwk' }),
    publicJwk,
    thumbprint: await calculateJwkThumbprint(publicJwk, 'sha256'),
  };
};

let cached: Promise<DpopKey> | undefined;

/** This deployment's key, derived once per server instance from `NUXT_APP_SECRET`. */
export const dpopKey = (): Promise<DpopKey> => {
  cached ??= deriveSecret('geins-dpop')
    .then(dpopKeyFromSecret)
    .catch((error: unknown) => {
      // A missing secret fails every call until it's set; don't cache that.
      cached = undefined;
      throw error;
    });
  return cached;
};

/** `rth`: base64url SHA-256 of the refresh token, built like RFC 9449's `ath`. */
export const refreshTokenHash = (refreshToken: string): string =>
  createHash('sha256').update(refreshToken, 'ascii').digest('base64url');

export interface DpopProofClaims {
  /** The HTTP method. */
  htm: string;
  /** The exact URL called, without query or fragment. */
  htu: string;
  /** On a refresh: binds the proof to this token with `rth`. */
  refreshToken?: string;
}

/** A fresh proof for one call. Geins accepts an `iat` up to 60 s old. */
export const signDpopProof = async (
  key: DpopKey,
  { htm, htu, refreshToken }: DpopProofClaims,
): Promise<string> =>
  new SignJWT({
    htm,
    htu,
    jti: randomUUID(),
    ...(refreshToken !== undefined && { rth: refreshTokenHash(refreshToken) }),
  })
    .setProtectedHeader({ alg: 'ES256', typ: 'dpop+jwt', jwk: key.publicJwk })
    .setIssuedAt()
    .sign(key.privateKey);
