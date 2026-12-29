// @vitest-environment node
/* eslint-disable import/order, import/first */
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  computed,
  effectScope,
  reactive,
  ref,
  shallowRef,
  type EffectScope,
  type Ref,
} from 'vue';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';

const mocks = vi.hoisted(() => ({
  router: undefined as unknown,
  route: undefined as unknown,
  slowPage: undefined as Promise<void> | undefined,
}));

mockNuxtImport('useRouter', () => () => mocks.router as Router);
mockNuxtImport('useRoute', () => () => mocks.route as never);

import { useSubPage, type SubPageEntry } from '../useSubPage';

const LIST = '/customers/sales-organisations';
const PAGE = `${LIST}/5`;

// A real router, so Back and Forward behave. Memory history leaves out the
// `back` entry that the browser one keeps in `history.state`.
const createTestRouter = () => {
  const history = createMemoryHistory();
  const push = history.push.bind(history);
  history.push = (to, data) =>
    push(to, { back: history.location || null, ...data });
  return createRouter({
    history,
    routes: [
      { path: LIST, component: {} },
      { path: `${LIST}/:id`, component: {} },
      { path: '/slow', component: {}, beforeEnter: () => mocks.slowPage },
    ],
  });
};

let scope: EffectScope | undefined;
afterEach(() => scope?.stop());

const setup = async ({
  url = `${PAGE}?tab=1`,
  entries = ref([{ key: 'a', saved: { _id: 'a' } }]),
  loaded = ref(true),
  tab = 1,
}: {
  url?: string;
  entries?: Ref<SubPageEntry[]>;
  loaded?: Ref<boolean>;
  tab?: number;
} = {}) => {
  const router = createTestRouter();
  mocks.router = router;
  await router.push(LIST);
  await router.push(url);
  // As Nuxt does it: a page that's being left keeps its own last route.
  const pageRoute = shallowRef(router.currentRoute.value);
  router.afterEach((to) => {
    if (to.path === PAGE) pageRoute.value = to;
  });
  mocks.route = reactive({
    path: computed(() => pageRoute.value.path),
    query: computed(() => pageRoute.value.query),
  });
  const push = vi.spyOn(router, 'push');
  const replace = vi.spyOn(router, 'replace');

  scope = effectScope();
  const subPage = scope.run(() =>
    useSubPage({ param: 'rep', tab, entries, loaded }),
  )!;
  const go = async (delta: number) => {
    router.go(delta);
    await flushPromises();
  };
  return {
    ...subPage,
    router,
    push,
    replace,
    entries,
    loaded,
    go,
    url: () => router.currentRoute.value.fullPath,
  };
};

describe('useSubPage', () => {
  it('pushes the open entry next to the tab, so Back returns to the list and Forward opens it again', async () => {
    const page = await setup();
    await page.open('a');
    expect(page.push).toHaveBeenCalledTimes(1);
    expect(page.url()).toBe(`${PAGE}?tab=1&rep=a`);
    expect(page.activeKey.value).toBe('a');

    await page.go(-1);
    expect(page.url()).toBe(`${PAGE}?tab=1`);
    expect(page.activeKey.value).toBeUndefined();

    await page.go(1);
    expect(page.activeKey.value).toBe('a');
  });

  it('opens from another tab in one navigation that switches the tab too', async () => {
    const page = await setup({ url: PAGE });
    await page.open('a');
    expect(page.push).toHaveBeenCalledTimes(1);
    expect(page.url()).toBe(`${PAGE}?tab=1&rep=a`);
    expect(page.activeKey.value).toBe('a');
  });

  it('leaves the tab out of the URL for the first tab, and keeps other parameters', async () => {
    const page = await setup({ url: `${PAGE}?view=x`, tab: 0 });
    await page.open('a');
    expect(page.url()).toBe(`${PAGE}?view=x&rep=a`);
    expect(page.activeKey.value).toBe('a');
  });

  it('does not navigate when the entry is already open or unknown', async () => {
    const page = await setup();
    await page.open('a');
    await page.open('a');
    await page.open('nope');
    expect(page.push).toHaveBeenCalledTimes(1);
  });

  describe('close', () => {
    it('steps back to the list it was opened from, so the next Back leaves the page', async () => {
      const page = await setup();
      await page.open('a');
      await page.close();
      await flushPromises();
      expect(page.url()).toBe(`${PAGE}?tab=1`);
      expect(page.replace).not.toHaveBeenCalled();

      await page.go(-1);
      expect(page.url()).toBe(LIST);
    });

    it('removes the parameter in place when the list is not the entry before', async () => {
      const page = await setup({ url: `${PAGE}?tab=1&rep=a` });
      expect(page.activeKey.value).toBe('a');
      await page.close();
      expect(page.url()).toBe(`${PAGE}?tab=1`);
      expect(page.activeKey.value).toBeUndefined();

      await page.go(-1);
      expect(page.url()).toBe(LIST);
    });

    // Back, another tab, Forward: the tab replaced the list's entry, but the
    // sub-page's own entry still names the list as the one before.
    it('lands on the list when the entry before has become another tab', async () => {
      const page = await setup({ url: PAGE });
      await page.router.push({
        path: PAGE,
        query: { tab: '1', rep: 'a' },
        state: { back: `${PAGE}?tab=1` },
      });
      await page.close();
      expect(page.url()).toBe(`${PAGE}?tab=1`);

      await page.go(-1);
      expect(page.url()).toBe(LIST);
    });
  });

  describe('once the user is leaving the page', () => {
    it('does not pull them back when the entries arrive late', async () => {
      const page = await setup({
        url: `${PAGE}?tab=1&rep=gone`,
        loaded: ref(false),
      });
      await page.router.push(LIST);
      page.loaded.value = true;
      await flushPromises();
      expect(page.url()).toBe(LIST);
    });

    it('does not cancel a navigation still on its way', async () => {
      const page = await setup({ entries: ref([{ key: 'draft-1' }]) });
      await page.open('draft-1');
      let ready = () => {};
      mocks.slowPage = new Promise((resolve) => (ready = resolve));
      const leaving = page.router.push('/slow');
      await flushPromises();
      page.entries.value[0]!.saved = { _id: '42' };
      await flushPromises();
      ready();
      await leaving;
      expect(page.url()).toBe('/slow');
    });

    it('still tidies the URL after a leave that was stopped', async () => {
      const page = await setup({ entries: ref([{ key: 'draft-1' }]) });
      await page.open('draft-1');
      const allow = page.router.beforeEach(() => false);
      await page.router.push(LIST);
      allow();
      page.entries.value[0]!.saved = { _id: '42' };
      await flushPromises();
      expect(page.url()).toBe(`${PAGE}?tab=1&rep=42`);
    });
  });

  describe('an id with nothing to open', () => {
    it('waits for the entries, then opens a known one', async () => {
      const page = await setup({
        url: `${PAGE}?tab=1&rep=b`,
        entries: ref([]),
        loaded: ref(false),
      });
      await flushPromises();
      expect(page.activeKey.value).toBeUndefined();
      expect(page.replace).not.toHaveBeenCalled();

      page.entries.value = [{ key: 'b', saved: { _id: 'b' } }];
      page.loaded.value = true;
      await flushPromises();
      expect(page.activeKey.value).toBe('b');
      expect(page.url()).toBe(`${PAGE}?tab=1&rep=b`);
    });

    it.each(['gone', 'draft-1'])(
      'falls back to the list for %s once the entries are in',
      async (id) => {
        const page = await setup({
          url: `${PAGE}?tab=1&rep=${id}`,
          loaded: ref(false),
        });
        page.loaded.value = true;
        await flushPromises();
        expect(page.url()).toBe(`${PAGE}?tab=1`);

        await page.go(-1);
        expect(page.url()).toBe(LIST);
      },
    );

    it('closes when the open entry is removed', async () => {
      const page = await setup();
      await page.open('a');
      page.entries.value = [];
      await flushPromises();
      expect(page.activeKey.value).toBeUndefined();
      expect(page.url()).toBe(`${PAGE}?tab=1`);
    });

    it('goes when the tab is left, and coming back lands on the list', async () => {
      const page = await setup();
      await page.open('a');
      // What ContentEditTabs does: the other parameters stay.
      await page.router.replace({ query: { rep: 'a' } });
      await flushPromises();
      expect(page.url()).toBe(PAGE);

      await page.router.replace({ query: { tab: '1' } });
      await flushPromises();
      expect(page.activeKey.value).toBeUndefined();
    });
  });

  describe('a draft', () => {
    it('uses its key until Save gives it an id, which then replaces it', async () => {
      const page = await setup({ entries: ref([{ key: 'draft-1' }]) });
      await page.open('draft-1');
      expect(page.url()).toBe(`${PAGE}?tab=1&rep=draft-1`);

      page.entries.value[0]!.saved = { _id: '42' };
      await flushPromises();
      expect(page.url()).toBe(`${PAGE}?tab=1&rep=42`);
      // Same key, so its page isn't remounted.
      expect(page.activeKey.value).toBe('draft-1');

      await page.go(-1);
      expect(page.url()).toBe(`${PAGE}?tab=1`);
    });

    it('opens under its real id when Forward brings back the key', async () => {
      const page = await setup({ entries: ref([{ key: 'draft-1' }]) });
      await page.open('draft-1');
      await page.go(-1);
      page.entries.value[0]!.saved = { _id: '42' };
      await page.go(1);
      expect(page.url()).toBe(`${PAGE}?tab=1&rep=42`);
      expect(page.activeKey.value).toBe('draft-1');
    });
  });

  it('keeps every opened entry until it is gone', async () => {
    const page = await setup({
      entries: ref([
        { key: 'a', saved: { _id: 'a' } },
        { key: 'b', saved: { _id: 'b' } },
        { key: 'c', saved: { _id: 'c' } },
      ]),
    });
    await page.open('b');
    await page.go(-1);
    await page.open('a');
    await page.go(-1);
    expect(page.openedEntries.value.map((e) => e.key)).toEqual(['a', 'b']);

    page.entries.value = page.entries.value.filter((e) => e.key !== 'a');
    expect(page.openedEntries.value.map((e) => e.key)).toEqual(['b']);
  });
});
