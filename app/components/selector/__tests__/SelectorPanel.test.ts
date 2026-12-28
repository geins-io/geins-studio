import { DOMWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { createI18n } from 'vue-i18n';
import { SelectorEntityType, SelectorMode } from '#shared/types';
import type {
  Brand,
  Category,
  SelectorEntity,
  SelectorList,
  SelectorSelectionInternal,
} from '#shared/types';
import en from '../../../../i18n/locales/en.json';
import { mountWithContext } from '../../../../test/helpers';
import SelectorPanel from '../SelectorPanel.vue';

const entity = (_id: string, name: string): SelectorEntity => ({
  _id,
  name,
});

const products = [entity('p1', 'Boots'), entity('p2', 'Gloves')];
const productOptions = [
  { id: 'product', group: 'ids', label: 'Products' },
  { id: 'category', group: 'categoryIds', label: 'Categories' },
  { id: 'brand', group: 'brandIds', label: 'Brands' },
];

// Labels carry the counts and plurals under test, so they need the real copy.
const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: { en, sv: en },
});

type Wrapper = Awaited<ReturnType<typeof mountWithContext>>;

const flush = async () => {
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

// The component is generic, which leaves its props out of the wrapper's type.
const setProps = (
  wrapper: { setProps(props: object): Promise<void> },
  props: object,
) => wrapper.setProps(props);

let mounted: Wrapper | undefined;
const mountPanel = async (props: Record<string, unknown>) => {
  mounted = await mountWithContext(SelectorPanel, {
    props: {
      selection: {},
      mode: SelectorMode.Advanced,
      entityKey: 'product',
      entities: products,
      options: productOptions,
      ...props,
    },
    slots: { default: () => h('button', { 'data-test': 'open' }, 'Browse') },
    global: { plugins: [i18n] },
  });
  return mounted;
};
afterEach(() => mounted?.unmount());

const open = async (wrapper: Wrapper) => {
  await wrapper.find('[data-test="open"]').trigger('click');
  await flush();
};
// The sheet teleports to the body, out of the wrapper's reach.
const sheet = () =>
  new DOMWrapper(document.body).find('[data-slot="sheet-content"]');
const buttonOf = (text: string) => {
  const button = sheet()
    .findAll('button')
    .find((b) => b.text() === text);
  if (!button) throw new Error(`no "${text}" button`);
  return button;
};
const row = (text: string) => {
  const match = sheet()
    .findAll('tbody tr')
    .find((tr) => tr.text().includes(text));
  if (!match) throw new Error(`no "${text}" row`);
  return match;
};
const checkbox = (text: string) => row(text).find('[role="checkbox"]');
const tick = async (text: string) => {
  await checkbox(text).trigger('click');
  await flush();
};
const goTo = async (label: string) => {
  await buttonOf(label).trigger('click');
  await flush();
};
const save = async () => {
  await buttonOf('Add selected').trigger('click');
  await flush();
};
const saved = (wrapper: Wrapper) =>
  wrapper.emitted('save')?.at(-1)?.[0] as SelectorSelectionInternal;
// The selected list is the only one in the sheet with outlined remove buttons.
const selectedItems = () =>
  sheet()
    .findAll('li')
    .filter((li) => li.classes().includes('py-1.5'));

beforeEach(() => {
  const store = useProductsStore();
  store.categories = [
    entity('c1', 'Shoes'),
    entity('c2', 'Tools'),
  ] as Category[];
  store.brands = [entity('b1', 'Acme'), entity('b2', 'Bolt')] as Brand[];
});

describe('SelectorPanel — products, categories and brands', () => {
  it('starts on the first option with the picks ticked and listed', async () => {
    const wrapper = await mountPanel({ selection: { ids: ['p2'] } });
    await open(wrapper);
    expect(checkbox('Gloves').attributes('aria-checked')).toBe('true');
    expect(checkbox('Boots').attributes('aria-checked')).toBe('false');
    expect(sheet().text()).toContain('Selected (1)');
    expect(selectedItems().map((li) => li.text())).toEqual(['p2Gloves']);
  });

  it('saves the picks of every option in one selection', async () => {
    const wrapper = await mountPanel({
      selection: { condition: 'and', ids: ['p1'], categoryIds: [] },
    });
    await open(wrapper);
    await tick('Gloves');
    await goTo('Categories');
    await tick('Shoes');
    await goTo('Brands');
    await tick('Acme');
    await save();
    expect(saved(wrapper)).toEqual({
      condition: 'and',
      ids: ['p1', 'p2'],
      categoryIds: ['c1'],
      brandIds: ['b1'],
    });
  });

  it('takes a product off in the table and in the selected list', async () => {
    const wrapper = await mountPanel({ selection: { ids: ['p1', 'p2'] } });
    await open(wrapper);
    await tick('Boots');
    expect(selectedItems().map((li) => li.text())).toEqual(['p2Gloves']);
    await selectedItems()[0]!.find('button').trigger('click');
    await flush();
    expect(checkbox('Gloves').attributes('aria-checked')).toBe('false');
    await save();
    expect(saved(wrapper)).toEqual({ ids: [] });
  });

  it.each([
    { label: 'Categories', name: 'Shoes', left: { categoryIds: ['c2'] } },
    { label: 'Brands', name: 'Acme', left: { brandIds: ['b2'] } },
  ])(
    'takes only the removed pick off under $label',
    async ({ label, name, left }) => {
      const selection = {
        ids: ['p1', 'p2'],
        categoryIds: ['c1', 'c2'],
        brandIds: ['b1', 'b2'],
      };
      const wrapper = await mountPanel({ selection });
      await open(wrapper);
      await goTo(label);
      const item = selectedItems().find((li) => li.text().includes(name));
      await item!.find('button').trigger('click');
      await flush();
      expect(checkbox(name).attributes('aria-checked')).toBe('false');
      expect(selectedItems()).toHaveLength(1);
      await save();
      expect(saved(wrapper)).toEqual({ ...selection, ...left });
    },
  );

  it('drops the picks on cancel', async () => {
    const wrapper = await mountPanel({ selection: { ids: ['p1'] } });
    await open(wrapper);
    await tick('Gloves');
    await buttonOf('Cancel').trigger('click');
    await flush();
    expect(wrapper.emitted('save')).toBeUndefined();
    await open(wrapper);
    await save();
    expect(saved(wrapper)).toEqual({ ids: ['p1'] });
  });

  it('keeps the option and the picks when closed without cancel', async () => {
    const wrapper = await mountPanel({ selection: { categoryIds: ['c1'] } });
    await open(wrapper);
    await goTo('Categories');
    await tick('Tools');
    await buttonOf('Close').trigger('click');
    await flush();
    await open(wrapper);
    expect(row('Shoes').exists()).toBe(true);
    await save();
    expect(saved(wrapper)).toEqual({ categoryIds: ['c1', 'c2'] });
  });

  it('follows a selection changed outside the panel', async () => {
    const wrapper = await mountPanel({ selection: { ids: ['p1'] } });
    await setProps(wrapper, { selection: { ids: ['p2'] } });
    await open(wrapper);
    expect(selectedItems().map((li) => li.text())).toEqual(['p2Gloves']);
  });
});

describe('SelectorPanel — SKUs', () => {
  const sku = (_id: string, name: string): SelectorEntity => ({
    ...entity(_id, name),
    productId: '10',
  });
  const skuProducts: SelectorEntity[] = [
    {
      ...entity('p-10', 'Jacket'),
      productId: '10',
      skus: [sku('s1', 'S'), sku('s2', 'M')],
    },
    { ...entity('s9', 'Cap'), productId: '11', isCollapsed: true },
  ];

  it('lists the picked SKUs with their product and saves their ids', async () => {
    const wrapper = await mountPanel({
      selection: { ids: ['s2'] },
      mode: SelectorMode.Simple,
      entities: skuProducts,
      entityType: SelectorEntityType.Sku,
      options: [productOptions[0]],
    });
    await open(wrapper);
    expect(selectedItems().map((li) => li.text())).toEqual(['s2Jacket (M)']);
    await tick('Cap');
    await save();
    expect(saved(wrapper)).toEqual({ ids: ['s2', 's9'] });
  });
});

describe('SelectorPanel — lists from the caller', () => {
  interface Company {
    _id: string;
    name: string;
    number: string;
    districtId: string;
  }
  const columnsFor = (row: Record<string, string>) =>
    useColumns<Record<string, string>>().getColumns([row], {
      selectable: true,
      excludeColumns: ['_id', 'districtId'],
    });
  const lists = (company: Partial<SelectorList<Company>> = {}) => [
    {
      id: 'district',
      rows: [
        { _id: 'd1', name: 'North' },
        { _id: 'd2', name: 'South' },
      ],
      columns: columnsFor({ _id: '', name: '' }),
    },
    {
      id: 'company',
      rows: [
        { _id: 'a1', name: 'Acme', number: 'K-1', districtId: 'd1' },
        { _id: 'a2', name: 'Bolt', number: 'K-2', districtId: 'd2' },
        { _id: 'a3', name: 'Cobalt', number: 'K-3', districtId: '' },
      ],
      columns: columnsFor({ _id: '', name: '', number: '', districtId: '' }),
      searchableFields: ['name', 'number'],
      isCovered: (row: Company, picks: Record<string, string[]>) =>
        !!picks.district?.includes(row.districtId),
      ...company,
    },
  ];
  const mountLists = (
    picks: Record<string, string[]>,
    company: Partial<SelectorList<Company>> = {},
    props: Record<string, unknown> = {},
  ) =>
    mountPanel({
      selection: { lists: picks },
      mode: SelectorMode.Simple,
      entityKey: 'company',
      entities: undefined,
      options: [
        { id: 'district', group: 'lists', label: 'Districts' },
        { id: 'company', group: 'lists', label: 'Companies' },
      ],
      lists: lists(company),
      ...props,
    });
  const isLocked = (text: string) =>
    checkbox(text).attributes('disabled') !== undefined;
  const isTicked = (text: string) =>
    checkbox(text).attributes('aria-checked') === 'true';

  it('saves the picks of every list', async () => {
    const wrapper = await mountLists({ district: [], company: ['a3'] });
    await open(wrapper);
    await tick('South');
    await goTo('Companies');
    await tick('Acme');
    expect(selectedItems().map((li) => li.text())).toEqual(['Acme', 'Cobalt']);
    await save();
    expect(saved(wrapper)).toEqual({
      lists: { district: ['d2'], company: ['a3', 'a1'] },
    });
  });

  it('ticks and locks what another pick gives, and drops it on save', async () => {
    const wrapper = await mountLists({ district: [], company: ['a1', 'a3'] });
    await open(wrapper);
    await tick('North');
    await goTo('Companies');
    expect(isTicked('Acme') && isLocked('Acme')).toBe(true);
    expect(isLocked('Bolt')).toBe(false);
    expect(selectedItems()[0]!.find('button').exists()).toBe(false);
    // Select all and clear leave the locked row as it is.
    const all = sheet().find('thead [role="checkbox"]');
    await all.trigger('click');
    await flush();
    await all.trigger('click');
    await flush();
    expect(isTicked('Acme')).toBe(true);
    expect(isTicked('Bolt')).toBe(false);
    await save();
    expect(saved(wrapper)).toEqual({
      lists: { district: ['d1'], company: [] },
    });
  });

  it('locks a fixed pick and keeps it on save', async () => {
    const wrapper = await mountLists(
      { district: ['d1'], company: ['a1', 'a3'] },
      { fixedIds: ['a1', 'a3'] },
    );
    await open(wrapper);
    await goTo('Companies');
    expect(isTicked('Cobalt') && isLocked('Cobalt')).toBe(true);
    expect(selectedItems().some((item) => item.find('button').exists())).toBe(
      false,
    );
    await save();
    expect(saved(wrapper).lists?.company).toEqual(['a1', 'a3']);
  });

  it('keeps picks the search hides', async () => {
    const wrapper = await mountLists({ company: ['a3'] });
    await open(wrapper);
    await goTo('Companies');
    await sheet().find('[data-test="table-search"] input').setValue('k-2');
    // TableView debounces its search.
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(sheet().findAll('tbody tr')).toHaveLength(1);
    await tick('Bolt');
    await save();
    expect(saved(wrapper).lists?.company).toEqual(['a3', 'a2']);
  });

  it('starts over on every open', async () => {
    const wrapper = await mountLists({ company: ['a3'] });
    await open(wrapper);
    await goTo('Companies');
    await tick('Bolt');
    await buttonOf('Close').trigger('click');
    await flush();
    await open(wrapper);
    expect(row('North').exists()).toBe(true);
    await save();
    expect(saved(wrapper).lists?.company).toEqual(['a3']);
  });

  it('stays on the open list when the lists change', async () => {
    const wrapper = await mountLists({ company: [] });
    await open(wrapper);
    await goTo('Companies');
    await setProps(wrapper, {
      options: [
        { id: 'district', group: 'lists', label: 'Districts' },
        { id: 'company', group: 'lists', label: 'Companies' },
      ],
    });
    await flush();
    expect(row('Acme').exists()).toBe(true);
  });

  it('warns above Save, going by the unsaved picks', async () => {
    const wrapper = await mountLists(
      { district: [] },
      {},
      {
        saveWarning: (selection: SelectorSelectionInternal) =>
          selection.lists?.district?.length ? 'Mind the companies' : undefined,
      },
    );
    await open(wrapper);
    const warning = () => sheet().find('[data-test="selector-save-warning"]');
    expect(warning().exists()).toBe(false);
    await tick('North');
    expect(warning().text()).toContain('Mind the companies');
  });
});
