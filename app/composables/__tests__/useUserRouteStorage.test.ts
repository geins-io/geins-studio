/* eslint-disable import/order, import/first */
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, type EffectScope } from 'vue';

mockNuxtImport('useRoute', () => () => ({ path: '/assets', meta: {} }));
mockNuxtImport('useUserStore', () => () => ({ user: { _id: 'u1' } }));

import { useUserRouteStorage } from '../useUserRouteStorage';

const KEY = 'geins-order-u1/assets';

const setCookie = (name: string, raw: string) => {
  document.cookie = `${name}=${raw}; path=/`;
};
const setJsonCookie = (name: string, value: unknown) =>
  setCookie(name, encodeURIComponent(JSON.stringify(value)));
const cookieNames = () =>
  document.cookie
    .split('; ')
    .filter(Boolean)
    .map((cookie) => cookie.split('=')[0]);

let scope: EffectScope;
const setup = <T>(prefix: string, options?: { default?: () => T }) =>
  scope.run(() => useUserRouteStorage<T>(prefix, options))!;

beforeEach(() => {
  scope = effectScope();
});

afterEach(() => {
  scope.stop();
  vi.restoreAllMocks();
  localStorage.clear();
  for (const name of cookieNames())
    document.cookie = `${name}=; path=/; max-age=-1`;
});

describe('useUserRouteStorage', () => {
  it('uses the default when nothing is saved', () => {
    expect(setup('geins-order', { default: () => ['a'] }).value).toEqual(['a']);
  });

  it('keeps a value without a default readable after a reload', async () => {
    setup<string[] | undefined>('geins-filters-pinned').value = ['a', 'b'];
    await nextTick();
    expect(setup<string[] | undefined>('geins-filters-pinned').value).toEqual([
      'a',
      'b',
    ]);
  });

  it('uses the default for a saved value it cannot read', () => {
    localStorage.setItem(KEY, '{not json');
    expect(setup('geins-order', { default: () => ['a'] }).value).toEqual(['a']);
  });

  it('falls back to the default when storage is blocked', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    setJsonCookie(KEY, ['b']);
    const order = setup('geins-order', { default: () => ['a'] });
    expect(order.value).toEqual(['a']);
    order.value = ['c'];
    await nextTick();
    expect(order.value).toEqual(['c']);
    expect(cookieNames()).toContain(KEY);
  });

  it('keeps the cookie, and saves no default over it, when storage is full', () => {
    const stored = new Map<string, string>();
    const full: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: (key) => stored.get(key) ?? null,
      // The default still fits, the cookie's value doesn't.
      setItem: (key, value) => {
        if (value.length < 6) return void stored.set(key, value);
        throw new DOMException('full', 'QuotaExceededError');
      },
    };
    vi.spyOn(window, 'localStorage', 'get').mockReturnValue(full as Storage);
    setJsonCookie(KEY, ['name', 'price']);
    expect(setup('geins-order', { default: () => [] }).value).toEqual([]);
    expect(cookieNames()).toContain(KEY);
    expect(stored.size).toBe(0);
  });
});

describe('useUserRouteStorage cookie migration', () => {
  it('takes over the cookie value and deletes the cookie', () => {
    setJsonCookie(KEY, ['name', 'åäö; x=1']);
    expect(setup<string[]>('geins-order').value).toEqual(['name', 'åäö; x=1']);
    expect(localStorage.getItem(KEY)).toBe('["name","åäö; x=1"]');
    expect(cookieNames()).toEqual([]);
  });

  it('moves the settings of other lists too, and no other cookies', () => {
    setJsonCookie('geins-cols-u1/orders', { id: false });
    setJsonCookie('geins-filters-pinned-trash-u1/assets', []);
    setCookie('geins-language', 'sv');
    setup('geins-order', { default: () => [] });
    expect(localStorage.getItem('geins-cols-u1/orders')).toBe('{"id":false}');
    expect(localStorage.getItem('geins-filters-pinned-trash-u1/assets')).toBe(
      '[]',
    );
    expect(cookieNames()).toEqual(['geins-language']);
  });

  it('keeps what is stored already over a cookie an old tab wrote', () => {
    localStorage.setItem(KEY, '["new"]');
    setJsonCookie(KEY, ['old']);
    expect(setup<string[]>('geins-order').value).toEqual(['new']);
    expect(cookieNames()).toEqual([]);
  });

  it.each(['%E0%A4%A', 'not-json', 'null', ''])(
    'drops an unusable cookie (%j) for the default',
    (raw) => {
      setCookie(KEY, raw);
      expect(setup('geins-order', { default: () => ['a'] }).value).toEqual([
        'a',
      ]);
      expect(cookieNames()).toEqual([]);
    },
  );
});
