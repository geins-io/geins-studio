import { promiseTimeout, useEventListener } from '@vueuse/core';
import { sessionEndsWithin } from '#shared/utils/auth-session';

const REFRESH_CHECK_INTERVAL_MS = 60_000;
// Long enough for another tab's token rotation to land in the shared cookie
// before a `RefreshTokenInvalid` session is re-read.
const INVALID_RECHECK_DELAY_MS = 1_500;

export default defineNuxtPlugin(async (_nuxtApp) => {
  const router = useRouter();
  const { geinsLogWarn } = useGeinsLog('plugins/auth-state.ts');
  const {
    authStateDiffers,
    session,
    sessionError,
    isAuthenticated,
    accountKey,
    authSignal,
    refresh,
    syncSession,
    isExpired,
    expiresSoon,
    logout,
  } = useGeinsAuth();

  // Refresh before the token expires instead of on the next API call, and as
  // soon as a tab becomes visible again: timers don't run while a laptop sleeps.
  // Never from a hidden tab: a sleeping Mac wakes briefly (Power Nap) and can
  // doze off before the rotated, single-use refresh token reaches the cookie.
  const refreshIfDue = async () => {
    if (
      document.visibilityState === 'hidden' ||
      !isAuthenticated.value ||
      !(isExpired() || expiresSoon())
    ) {
      return;
    }
    try {
      await refresh();
    } catch (error) {
      geinsLogWarn('proactive refresh failed:', error);
    }
  };
  // A session ends for good at its cap, however active the user is. Close to
  // it, sign out at a natural moment (load, tab back in view) so the user signs
  // in for a fresh one, never from the poll: that would land mid-edit.
  const nearSessionCap = () =>
    isAuthenticated.value &&
    !!session.value &&
    sessionEndsWithin(session.value);
  const signInAgain = async (): Promise<boolean> => {
    try {
      // The address bar, not `router.currentRoute`: on load, plugins run
      // before the router's first navigation.
      const { pathname, search, hash } = window.location;
      await logout({
        redirect: `${pathname}${search}${hash}`,
        reason: 'session-ended',
      });
      return true;
    } catch (error) {
      geinsLogWarn('signing out close to the session cap failed:', error);
      return false;
    }
  };
  // The tab's copy of the session may be old: if another tab signed in again
  // meanwhile, `logout()` would revoke that new session. Re-read it first.
  const signInAgainIfStillNearCap = async () => {
    try {
      await refresh();
    } catch (error) {
      geinsLogWarn('re-reading the session close to its cap failed:', error);
      return;
    }
    if (nearSessionCap()) {
      await signInAgain();
    }
  };

  // Before the await below: code after it runs outside the app's effect scope,
  // where `usePollWhile` can't register its cleanup. Neither does anything
  // until `isAuthenticated`, so the session read still comes first.
  usePollWhile(isAuthenticated, refreshIfDue, REFRESH_CHECK_INTERVAL_MS);
  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState !== 'visible') {
      return;
    }
    if (nearSessionCap()) {
      void signInAgainIfStillNearCap();
    } else {
      void refreshIfDue();
    }
  });

  // Plugins run before the route middleware, which needs the session.
  try {
    await syncSession();
  } catch (error) {
    geinsLogWarn('reading the session failed:', error);
  }

  if (nearSessionCap() && (await signInAgain())) {
    // The page is leaving. Stop here: the route middleware would find no
    // session and replace this navigation with its own login redirect.
    return new Promise<never>(() => {});
  }

  // Another tab's login, account switch, refresh or logout. Each tab re-reads
  // its own session (the cookie is shared) and acts on what it finds, so one
  // tab's failed fetch can never log out the others.
  watch(authSignal, async (signal) => {
    if (!signal) {
      return;
    }
    const previousAccountKey = accountKey.value;
    try {
      await syncSession();
    } catch (error) {
      geinsLogWarn(`syncing the session after ${signal.type} failed:`, error);
      return;
    }
    const onAuthPage = router.currentRoute.value.path.startsWith('/auth');
    if (!isAuthenticated.value) {
      if (signal.type === 'signed-out' && !onAuthPage) {
        await navigateTo('/auth/login', { external: true });
      }
      return;
    }
    if (onAuthPage) {
      await navigateTo('/');
    } else if (previousAccountKey && accountKey.value !== previousAccountKey) {
      // Full reload: this tab's stores and open page hold the previous
      // account's data.
      await navigateTo('/', { external: true });
    }
  });

  // Watch for changes in the auth state to set the cookie that is used for the app skeleton state
  watch(
    isAuthenticated,
    (value) => {
      useCookie<boolean>('geins-auth').value = value;
    },
    { immediate: true },
  );

  // Logging out is this tab's deliberate decision, never a side effect of a
  // failed fetch. A `RefreshTokenInvalid` session is re-read once first:
  // another tab may have just rotated the token.
  const authStateHandler = async () => {
    if (session.value?.mfaActive || !authStateDiffers.value) {
      return;
    }
    if (sessionError.value === 'RefreshTokenInvalid') {
      await promiseTimeout(INVALID_RECHECK_DELAY_MS);
      try {
        await refresh();
      } catch (error) {
        geinsLogWarn('re-checking an invalid session failed:', error);
      }
      if (!authStateDiffers.value) {
        return;
      }
    }
    clearError();
    await logout();
  };

  watch(authStateDiffers, authStateHandler, { immediate: true });
});
