import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useAppUrl } from '../useAppUrl';

const state = vi.hoisted(() => ({
  requestUrl: 'https://studio.litium.cloud/auth/login',
  requestOptions: undefined as unknown,
}));

mockNuxtImport('useRequestURL', () => (options?: unknown) => {
  state.requestOptions = options;
  return new URL(state.requestUrl);
});

describe('useAppUrl', () => {
  beforeEach(() => {
    // The test app's real runtime config; Nuxt's own setup reads it too.
    useRuntimeConfig().public.baseUrl = '';
    state.requestUrl = 'https://studio.litium.cloud/auth/login';
    state.requestOptions = undefined;
  });

  it('links to the origin Studio was opened at when no base URL is set', () => {
    const { origin, appUrl } = useAppUrl();

    expect(origin).toBe('https://studio.litium.cloud');
    expect(appUrl('/auth/reset-password?token={token}')).toBe(
      'https://studio.litium.cloud/auth/reset-password?token={token}',
    );
    expect(state.requestOptions).toEqual({ xForwardedHost: true });
  });

  it('prefers the configured base URL, without its trailing slash', () => {
    useRuntimeConfig().public.baseUrl = 'https://studio.geins.io/';

    const { origin, appUrl } = useAppUrl();

    expect(origin).toBe('https://studio.geins.io');
    expect(appUrl('auth/login')).toBe('https://studio.geins.io/auth/login');
  });

  it('keeps the port of a local origin', () => {
    state.requestUrl = 'http://localhost:3000/';

    expect(useAppUrl().appUrl('/x')).toBe('http://localhost:3000/x');
  });
});
