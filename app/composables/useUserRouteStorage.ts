import { StorageSerializers, useStorage } from '@vueuse/core';
import type { RemovableRef } from '@vueuse/core';

const LEGACY_COOKIE = /^geins-(cols|order|filters-pinned)-/;

/**
 * cutover: moves the settings from the cookies they were kept in, and deletes
 * those. Remove this about three months after its release; the cookies left by
 * then expire on their own, a year after they were last written.
 *
 * Takes every list's cookies, not just this one's: a cookie from before a
 * `columnsVersion` bump is never read by name again.
 */
function migrateLegacyCookies() {
  for (const cookie of document.cookie.split('; ')) {
    const separator = cookie.indexOf('=');
    const name = cookie.slice(0, separator);
    if (separator < 0 || !LEGACY_COOKIE.test(name)) continue;

    // A tab still on the old version writes default cookies again, so what is
    // stored already wins.
    if (localStorage.getItem(name) === null) {
      const value = readCookieJson(cookie.slice(separator + 1));
      if (value !== undefined) localStorage.setItem(name, value);
    }
    // Not reached when a write fails, so blocked or full storage keeps the cookie.
    document.cookie = `${name}=; path=/; max-age=-1`;
  }
}

/** The cookie's JSON text, or `undefined` when it can't be read or is empty. */
function readCookieJson(raw: string): string | undefined {
  try {
    const json = decodeURIComponent(raw);
    return JSON.parse(json) === null ? undefined : json;
  } catch {
    return undefined;
  }
}

/**
 * A `localStorage` value scoped to the signed-in user and the current route
 * path — per-list UI preferences such as column visibility, column order and
 * pinned filters. The key is `${prefix}-${userId}${path}`. Blocked or full
 * storage never throws: the value then lasts as long as the page.
 */
export function useUserRouteStorage<T>(
  prefix: string,
  options: { default?: () => T } = {},
): RemovableRef<T> {
  const { geinsLogWarn } = useGeinsLog('composables/useUserRouteStorage.ts');
  const { path } = useRoute();
  const { user } = useUserStore();
  const userId = user?._id || 'default';

  let migrated = true;
  try {
    migrateLegacyCookies();
  } catch (error) {
    migrated = false;
    geinsLogWarn('could not move saved list settings from cookies', error);
  }

  // No storage argument: `useStorage` then looks `localStorage` up in a
  // try/catch, which `useLocalStorage` doesn't, so blocked storage would throw.
  return useStorage<T>(
    `${prefix}-${userId}${path}`,
    () => options.default?.() as T,
    undefined,
    {
      // Without a default VueUse can't guess the type and would write `String(value)`.
      serializer: StorageSerializers.object,
      // A saved default would win over the cookie on the next visit.
      writeDefaults: migrated,
      onError: (error) =>
        geinsLogWarn('could not read or save list settings', error),
    },
  );
}
