import { beforeEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { createI18n } from 'vue-i18n';
import {
  SelectorCondition,
  SelectorMode,
  SelectorSelectionStrategy,
  SelectorSelectionType,
} from '#shared/types';
import type {
  Brand,
  Category,
  SelectorEntity,
  SelectorList,
  SelectorSelectionInternal,
} from '#shared/types';
import en from '../../../../i18n/locales/en.json';
import { mountWithContext } from '../../../../test/helpers';
import SelectorSelection from '../SelectorSelection.vue';

const entity = (_id: string, name: string): SelectorEntity => ({
  _id,
  name,
});

// Labels carry the counts and plurals under test, so they need the real copy.
const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: { en, sv: en },
});

type Wrapper = Awaited<ReturnType<typeof mountWithContext>>;

const mountSelection = (
  props: Record<string, unknown>,
  slots: Record<string, () => string> = {},
) =>
  mountWithContext(SelectorSelection, {
    props: {
      selection: {},
      type: SelectorSelectionType.Include,
      mode: SelectorMode.Advanced,
      entityKey: 'product',
      entities: [entity('p1', 'Boots')],
      selectionStrategy: SelectorSelectionStrategy.All,
      ...props,
    },
    slots,
    global: { plugins: [i18n] },
  });

const tags = (wrapper: Wrapper) =>
  wrapper.findAllComponents({ name: 'SelectorTag' });
const tagTexts = (wrapper: Wrapper) => tags(wrapper).map((tag) => tag.text());
const linkingWords = (wrapper: Wrapper) =>
  wrapper
    .findAllComponents({ name: 'SelectorLinkingWord' })
    .map((word) => word.text());
const removeTag = async (wrapper: Wrapper, text: string) => {
  const tag = tags(wrapper).find((t) => t.text() === text);
  if (!tag) throw new Error(`no "${text}" tag`);
  await tag.find('button').trigger('click');
  await nextTick();
};
const browse = (wrapper: Wrapper) =>
  wrapper.findAll('button').find((b) => b.text() === 'Browse');

beforeEach(() => {
  const store = useProductsStore();
  store.categories = [
    entity('c1', 'Shoes'),
    entity('c2', 'Tools'),
  ] as Category[];
  store.brands = [entity('b1', 'Acme')] as Brand[];
});

describe('SelectorSelection — products, categories and brands', () => {
  it('says what an empty selection means', async () => {
    const all = await mountSelection({});
    expect(tagTexts(all)).toEqual(['All products']);
    expect(tags(all)[0]!.find('button').exists()).toBe(false);
    const none = await mountSelection({
      selectionStrategy: SelectorSelectionStrategy.None,
    });
    expect(tagTexts(none)).toEqual(['No products']);
    const excluded = await mountSelection({
      type: SelectorSelectionType.Exclude,
    });
    expect(tagTexts(excluded)).toEqual(['No products']);
  });

  it('shows a tag per category and brand, and one for all products', async () => {
    const wrapper = await mountSelection({
      selection: {
        condition: SelectorCondition.And,
        categoryIds: ['c1', 'c2'],
        brandIds: ['b1'],
        ids: ['p1', 'p2'],
      },
    });
    expect(tagTexts(wrapper)).toEqual([
      'Shoes',
      'Tools',
      'Acme',
      'Manually selected products (2)',
    ]);
    expect(linkingWords(wrapper)[0]).toBe('or');
    expect(linkingWords(wrapper).at(-1)).toBe('and also');
    expect(wrapper.findAll('[role="radio"]')).toHaveLength(2);
  });

  it('has no linking word before products alone', async () => {
    const wrapper = await mountSelection({ selection: { ids: ['p1'] } });
    expect(linkingWords(wrapper)).toEqual([]);
    expect(wrapper.find('[role="radio"]').exists()).toBe(false);
  });

  it('removes one category, and every product at once', async () => {
    const selection = ref<SelectorSelectionInternal>({
      categoryIds: ['c1', 'c2'],
      ids: ['p1', 'p2'],
    });
    const wrapper = await mountSelection({ selection: selection.value });
    await removeTag(wrapper, 'Shoes');
    expect(selection.value.categoryIds).toEqual(['c2']);
    await removeTag(wrapper, 'Manually selected products (2)');
    expect(selection.value.ids).toEqual([]);
  });

  it('browses products, categories and brands; only the entity in simple mode', async () => {
    const options = async (props: Record<string, unknown>) =>
      (await mountSelection(props))
        .findComponent({ name: 'SelectorPanel' })
        .props('options');
    expect(await options({})).toEqual([
      { id: 'product', group: 'ids', label: 'Products' },
      { id: 'category', group: 'categoryIds', label: 'Categories' },
      { id: 'brand', group: 'brandIds', label: 'Brands' },
    ]);
    expect(await options({ mode: SelectorMode.Simple })).toEqual([
      { id: 'product', group: 'ids', label: 'Products' },
    ]);
    expect(
      await options({ mode: SelectorMode.Simple, entityKey: 'company' }),
    ).toEqual([{ id: 'entity', group: 'ids', label: 'Companies' }]);
  });

  it("takes over the panel's saved selection", async () => {
    const wrapper = await mountSelection({ selection: { ids: ['p1'] } });
    const next = { ids: ['p1'], categoryIds: ['c1'] };
    wrapper.findComponent({ name: 'SelectorPanel' }).vm.$emit('save', next);
    await nextTick();
    expect(wrapper.emitted('update:selection')?.at(-1)).toEqual([next]);
  });

  it('is view-only when disabled', async () => {
    const wrapper = await mountSelection({
      selection: { categoryIds: ['c1'], ids: ['p1'] },
      disabled: true,
    });
    expect(browse(wrapper)).toBeUndefined();
    expect(tags(wrapper).some((tag) => tag.find('button').exists())).toBe(
      false,
    );
  });
});

describe('SelectorSelection — lists from the caller', () => {
  const lists = (fixedIds: string[] = []): SelectorList[] => [
    {
      id: 'district',
      rows: [entity('d1', 'North'), entity('d2', 'South')],
      columns: [],
      fixedIds,
    },
    {
      id: 'company',
      rows: [entity('a1', 'Acme'), entity('a2', 'Bolt')],
      columns: [],
      fixedIds,
      tagLabel: (count) => `${count} companies`,
    },
  ];
  const picks = { district: ['d1', 'd2'], company: ['a1', 'a2'] };
  const savedPicks = (wrapper: Wrapper) =>
    (
      wrapper.emitted('update:selection')?.at(-1)?.[0] as
        | SelectorSelectionInternal
        | undefined
    )?.lists;

  it('shows a tag per pick, or one for a whole list', async () => {
    const wrapper = await mountSelection({
      lists: lists(),
      selection: { lists: picks },
    });
    expect(tagTexts(wrapper)).toEqual(['North', 'South', '2 companies']);
    expect(linkingWords(wrapper)).toEqual(['or', 'and also']);
    expect(wrapper.find('[role="radio"]').exists()).toBe(false);
    expect(
      wrapper.findComponent({ name: 'SelectorPanel' }).props('options'),
    ).toEqual([
      { id: 'district', group: 'lists', label: 'Districts' },
      { id: 'company', group: 'lists', label: 'Companies' },
    ]);
  });

  it('removes one pick, or a whole list', async () => {
    const props = { lists: lists(), selection: { lists: picks } };
    const wrapper = await mountSelection(props);
    await removeTag(wrapper, 'North');
    expect(savedPicks(wrapper)).toEqual({ ...picks, district: ['d2'] });
    const other = await mountSelection(props);
    await removeTag(other, '2 companies');
    expect(savedPicks(other)).toEqual({ ...picks, company: [] });
  });

  it('never removes a fixed pick', async () => {
    const wrapper = await mountSelection({
      lists: lists(['d1', 'a1']),
      selection: { lists: picks },
    });
    expect(tags(wrapper).map((tag) => tag.find('button').exists())).toEqual([
      false,
      true,
      true,
    ]);
    await removeTag(wrapper, '2 companies');
    expect(savedPicks(wrapper)?.company).toEqual(['a1']);
    const onlyFixed = await mountSelection({
      lists: lists(['a1']),
      selection: { lists: { company: ['a1'] } },
    });
    expect(tags(onlyFixed)[0]!.find('button').exists()).toBe(false);
  });

  it("shows the caller's empty text", async () => {
    const wrapper = await mountSelection(
      { lists: lists(), selection: { lists: { district: [], company: [] } } },
      { empty: () => 'Nothing picked yet' },
    );
    expect(wrapper.text()).toContain('Nothing picked yet');
    expect(tags(wrapper)).toHaveLength(0);
  });

  it('can keep Browse off', async () => {
    const wrapper = await mountSelection({
      lists: lists(),
      browseDisabled: true,
    });
    expect(browse(wrapper)?.attributes('disabled')).toBeDefined();
  });
});
