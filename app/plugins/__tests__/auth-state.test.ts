/* eslint-disable import/order, import/first */
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  beforeEach,
  afterAll,
} from 'vitest';
import { computed, nextTick, ref } from 'vue';
import type { Session } from '#shared/types';

const { auth } = vi.hoisted(() => ({
  auth: {
    refresh: vi.fn(),
    syncSession: vi.fn(),
    expiresSoon: vi.fn(() => true),
    logout: vi.fn(async () => {}),
  },
}));

const session = ref<Session | null>(null);
const isAuthenticated = computed(
  () => !!session.value?.isAuthenticated && !!session.value?.accountKey,
);

// Complete enough for the app's own plugins, which boot with this mock too.
mockNuxtImport('useGeinsAuth', () => () => ({
  session,
  isAuthenticated,
  sessionError: computed(() => undefined),
  authStateDiffers: computed(() => false),
  accountKey: computed(() => session.value?.accountKey),
  authSignal: ref(undefined),
  refresh: auth.refresh,
  syncSession: auth.syncSession,
  isExpired: () => false,
  expiresSoon: auth.expiresSoon,
  logout: auth.logout,
}));

import authState from '../auth-state';

const signedIn: Session = {
  isAuthenticated: true,
  accountKey: 'account-1',
  tokenExpires: 1000,
};

const setVisibility = async (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
  await nextTick();
};

describe('auth-state plugin', () => {
  const warnings: string[] = [];

  // Run once, as at boot: signed out until the session read signs in. Each
  // run adds another poll and listener.
  beforeAll(async () => {
    session.value = null;
    await nextTick();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    auth.syncSession.mockImplementation(async () => {
      session.value = signedIn;
      return session.value;
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation((...args) => {
      warnings.push(args.map(String).join(' '));
    });
    const nuxtApp = useNuxtApp();
    await nuxtApp.runWithContext(() => authState(nuxtApp));
    warn.mockRestore();
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  beforeEach(async () => {
    session.value = signedIn;
    auth.expiresSoon.mockReturnValue(true);
    await setVisibility('visible');
    vi.clearAllMocks();
  });

  // The poll's cleanup needs the app's effect scope, which ends at the
  // plugin's first await.
  it('sets up the refresh poll without an effect scope warning', () => {
    expect(warnings.filter((w) => w.includes('onScopeDispose'))).toEqual([]);
  });

  // Not counted: the poll the app's boot registered starts on that sign-in too.
  it('polls once the session read has signed in, and refreshes a due token', async () => {
    await vi.advanceTimersByTimeAsync(60_000);
    expect(auth.refresh).toHaveBeenCalled();
  });

  it("doesn't refresh on the poll before the token is due", async () => {
    auth.expiresSoon.mockReturnValue(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(auth.refresh).not.toHaveBeenCalled();
  });

  // Not counted: the app's boot registered a listener too.
  it('refreshes a due token when the tab becomes visible', () => {
    document.dispatchEvent(new Event('visibilitychange'));
    expect(auth.refresh).toHaveBeenCalled();
  });

  // A sleeping machine that wakes briefly can lose the response, and with it
  // the rotated single-use refresh token.
  it("doesn't refresh on the poll while the tab is hidden, even when the token is due", async () => {
    await setVisibility('hidden');
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(auth.refresh).not.toHaveBeenCalled();
  });

  it('refreshes a due token once a hidden tab becomes visible', async () => {
    await setVisibility('hidden');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(auth.refresh).not.toHaveBeenCalled();

    await setVisibility('visible');
    expect(auth.refresh).toHaveBeenCalled();
  });

  it('refreshes on the poll again once a hidden tab is visible', async () => {
    await setVisibility('hidden');
    await setVisibility('visible');
    auth.refresh.mockClear();

    await vi.advanceTimersByTimeAsync(60_000);
    expect(auth.refresh).toHaveBeenCalled();
  });

  it('neither polls nor refreshes on visibility while signed out', async () => {
    session.value = null;
    await nextTick();
    await vi.advanceTimersByTimeAsync(60_000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(auth.refresh).not.toHaveBeenCalled();
  });

  describe('close to the session cap', () => {
    const capIn = (ms: number): Session => ({
      ...signedIn,
      sessionExpiresAt: Math.floor((Date.now() + ms) / 1000),
    });
    const currentPath = () =>
      `${window.location.pathname}${window.location.search}${window.location.hash}`;

    it('re-reads the session, then signs out to the login page, back to this page, when the tab becomes visible', async () => {
      session.value = capIn(60 * 60_000);
      await setVisibility('visible');
      await vi.waitFor(() =>
        expect(auth.logout).toHaveBeenCalledWith({
          redirect: currentPath(),
          reason: 'session-ended',
        }),
      );
      expect(auth.refresh).toHaveBeenCalled();
    });

    // Its logout would revoke the new session.
    it("doesn't sign out on visible when another tab signed in again meanwhile", async () => {
      session.value = capIn(60 * 60_000);
      auth.refresh.mockImplementationOnce(async () => {
        session.value = capIn(30 * 24 * 60 * 60_000);
        return session.value;
      });
      await setVisibility('visible');
      await vi.waitFor(() => expect(auth.refresh).toHaveBeenCalled());
      await nextTick();
      expect(auth.logout).not.toHaveBeenCalled();
    });

    it("doesn't sign out on visible when re-reading the session fails", async () => {
      session.value = capIn(60 * 60_000);
      auth.refresh.mockRejectedValue(new Error('offline'));
      try {
        await setVisibility('visible');
        await vi.waitFor(() => expect(auth.refresh).toHaveBeenCalled());
        await nextTick();
        expect(auth.logout).not.toHaveBeenCalled();
      } finally {
        auth.refresh.mockReset();
      }
    });

    // Mid-work: signing out there is what this avoids.
    it("doesn't sign out on the poll", async () => {
      session.value = capIn(60 * 60_000);
      await nextTick();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(auth.logout).not.toHaveBeenCalled();
    });

    it("doesn't sign out when the cap is more than 8 hours away", async () => {
      session.value = capIn(9 * 60 * 60_000);
      await setVisibility('visible');
      expect(auth.logout).not.toHaveBeenCalled();
      expect(auth.refresh).toHaveBeenCalled();
    });

    it("doesn't sign out without a cap", async () => {
      await setVisibility('visible');
      expect(auth.logout).not.toHaveBeenCalled();
    });

    // Last: this run adds another poll and listener.
    it('signs out once the session read on load finds it, and stops there', async () => {
      auth.syncSession.mockImplementation(async () => {
        session.value = capIn(60 * 60_000);
        return session.value;
      });
      const nuxtApp = useNuxtApp();
      let settled = false;
      void Promise.resolve(
        nuxtApp.runWithContext(() => authState(nuxtApp)),
      ).then(() => (settled = true));
      await vi.waitFor(() =>
        expect(auth.logout).toHaveBeenCalledWith({
          redirect: currentPath(),
          reason: 'session-ended',
        }),
      );
      await nextTick();
      expect(settled).toBe(false);
    });
  });
});
