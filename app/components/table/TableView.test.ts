import { afterEach, describe, it, expect, vi } from 'vitest';
import { defineComponent, h, nextTick, ref, type Plugin } from 'vue';
import { createI18n } from 'vue-i18n';
import { TableMode } from '#shared/types';
import { useColumns } from '@/composables/useColumns';
import { mountWithContext } from '../../../test/helpers';
import type { ColumnDef, Table } from '@tanstack/vue-table';
import { TableHeaderSort, TableView } from '#components';

interface Row {
  _id: string;
  name: string;
}

const columns: ColumnDef<Row>[] = [
  {
    id: 'name',
    accessorKey: 'name',
    header: ({ column }) => h(TableHeaderSort<Row>, { column, title: 'Name' }),
    cell: ({ row }) => h('span', { 'data-test': 'name' }, row.original.name),
  },
];

const rows: Row[] = [
  { _id: '2', name: 'b' },
  { _id: '1', name: 'a' },
  { _id: '3', name: 'c' },
];

type Wrapper = Awaited<ReturnType<typeof mountWithContext>>;

const names = (wrapper: Wrapper) =>
  wrapper.findAll('[data-test="name"]').map((cell) => cell.text());

const tableOf = (wrapper: Wrapper) =>
  wrapper
    .findComponent({ name: 'TablePagination' })
    .props('table') as Table<Row>;

const nextPageButton = (wrapper: Wrapper) => {
  const button = wrapper
    .findAll('button')
    .find((b) => b.text().includes('Go to next page'));
  if (!button) throw new Error('next page button not found');
  return button;
};

const mountTable = (props: Record<string, unknown>) =>
  mountWithContext(TableView, {
    props: { columns, data: rows, mode: TableMode.Simple, ...props },
  });

describe('TableView — server mode', () => {
  const serverProps = {
    dataSource: 'server',
    rowCount: 90,
    pagination: { pageIndex: 0, pageSize: 30 },
    sorting: [],
  };

  it('emits update:pagination on next page', async () => {
    const wrapper = await mountTable(serverProps);
    await nextPageButton(wrapper).trigger('click');
    expect(wrapper.emitted('update:pagination')?.[0]).toEqual([
      { pageIndex: 1, pageSize: 30 },
    ]);
  });

  it('emits a single-column update:sorting on header click', async () => {
    const wrapper = await mountTable({
      ...serverProps,
      sorting: [{ id: 'other', desc: true }],
    });
    await wrapper.find('th button').trigger('click');
    expect(wrapper.emitted('update:sorting')?.[0]).toEqual([
      [{ id: 'name', desc: false }],
    ]);
  });

  it('takes the total and page count from rowCount', async () => {
    const wrapper = await mountTable(serverProps);
    const table = tableOf(wrapper);
    expect(table.options.rowCount).toBe(90);
    expect(table.getPageCount()).toBe(3);
    expect(table.getCanNextPage()).toBe(true);
  });

  it('renders the rows as given, without re-sorting them', async () => {
    const wrapper = await mountTable({
      ...serverProps,
      sorting: [{ id: 'name', desc: false }],
    });
    expect(names(wrapper)).toEqual(['b', 'a', 'c']);
  });

  it('keeps the current rows while a later page loads', async () => {
    const wrapper = await mountTable({ ...serverProps, loading: true });
    expect(names(wrapper)).toEqual(['b', 'a', 'c']);
    expect(wrapper.find('[aria-busy="true"]').exists()).toBe(true);
  });

  it('dims the current rows only once a refetch runs past the delay', async () => {
    const loading = ref(false);
    const Host = defineComponent({
      setup: () => () =>
        h(TableView<Row, unknown>, {
          columns,
          data: rows,
          mode: TableMode.Simple,
          ...serverProps,
          dataSource: 'server',
          loading: loading.value,
        }),
    });
    const wrapper = await mountWithContext(Host);
    vi.useFakeTimers();
    try {
      loading.value = true;
      await nextTick();
      expect(wrapper.find('[aria-busy="true"]').exists()).toBe(true);
      expect(wrapper.find('table').classes()).not.toContain('opacity-60');

      vi.advanceTimersByTime(200);
      await nextTick();
      expect(wrapper.find('table').classes()).toEqual(
        expect.arrayContaining(['opacity-60', 'pointer-events-none']),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('writes search without debouncing', async () => {
    const wrapper = await mountTable({
      ...serverProps,
      showSearch: true,
      search: '',
    });
    await wrapper.find('[data-test="table-search"] input').setValue('hero');
    expect(wrapper.emitted('update:search')?.[0]).toEqual(['hero']);
  });
});

describe('TableView — client mode', () => {
  it('sorts and pages the rows itself', async () => {
    const wrapper = await mountTable({ pageSize: 2 });
    expect(names(wrapper)).toEqual(['b', 'a']);

    await wrapper.find('th button').trigger('click');
    expect(names(wrapper)).toEqual(['a', 'b']);
    expect(wrapper.emitted('update:sorting')).toBeUndefined();

    const table = tableOf(wrapper);
    expect(table.getPageCount()).toBe(2);
    await nextPageButton(wrapper).trigger('click');
    expect(names(wrapper)).toEqual(['c']);
    expect(wrapper.emitted('update:pagination')).toBeUndefined();
  });

  it('follows a changed pageSize prop', async () => {
    const pageSize = ref(2);
    const Host = defineComponent({
      setup: () => () =>
        h(TableView<Row, unknown>, {
          columns,
          data: rows,
          mode: TableMode.Simple,
          pageSize: pageSize.value,
        }),
    });
    const wrapper = await mountWithContext(Host);
    pageSize.value = 60;
    await nextTick();
    expect(tableOf(wrapper).getState().pagination.pageSize).toBe(60);
    expect(names(wrapper)).toEqual(['b', 'a', 'c']);
  });

  describe('keepPage', () => {
    const many = (count: number): Row[] =>
      Array.from({ length: count }, (_, i) => ({
        _id: `${i}`,
        name: `row ${i}`,
      }));
    const mountPaged = async (keepPage: boolean) => {
      const data = ref(many(5));
      const Host = defineComponent({
        setup: () => () =>
          h(TableView<Row, unknown>, {
            columns,
            data: data.value,
            mode: TableMode.Simple,
            pageSize: 2,
            keepPage,
          }),
      });
      const wrapper = await mountWithContext(Host);
      const setData = async (next: Row[]) => {
        data.value = next;
        await nextTick();
        await nextTick();
      };
      return { wrapper, setData };
    };

    it('stays on the page when a row is removed', async () => {
      const { wrapper, setData } = await mountPaged(true);
      await nextPageButton(wrapper).trigger('click');
      expect(names(wrapper)).toEqual(['row 2', 'row 3']);

      await setData(many(5).filter((row) => row._id !== '2'));
      expect(names(wrapper)).toEqual(['row 3', 'row 4']);
    });

    it('steps back when the last page empties, and to page 1 for more rows', async () => {
      const { wrapper, setData } = await mountPaged(true);
      await nextPageButton(wrapper).trigger('click');
      await nextPageButton(wrapper).trigger('click');
      expect(names(wrapper)).toEqual(['row 4']);

      await setData(many(4));
      expect(names(wrapper)).toEqual(['row 2', 'row 3']);

      await setData(many(5));
      expect(names(wrapper)).toEqual(['row 0', 'row 1']);
    });

    it('steps back when a reload answers fewer rows before it ends', async () => {
      const data = ref(many(5));
      const loading = ref(false);
      const Host = defineComponent({
        setup: () => () =>
          h(TableView<Row, unknown>, {
            columns,
            data: data.value,
            mode: TableMode.Simple,
            pageSize: 2,
            keepPage: true,
            loading: loading.value,
          }),
      });
      const wrapper = await mountWithContext(Host);
      await nextPageButton(wrapper).trigger('click');
      await nextPageButton(wrapper).trigger('click');

      loading.value = true;
      await nextTick();
      data.value = many(4);
      await nextTick();
      loading.value = false;
      await nextTick();
      await nextTick();
      expect(names(wrapper)).toEqual(['row 2', 'row 3']);
    });

    it('goes back to page 1 without it', async () => {
      const { wrapper, setData } = await mountPaged(false);
      await nextPageButton(wrapper).trigger('click');
      await setData(many(5).filter((row) => row._id !== '2'));
      expect(names(wrapper)).toEqual(['row 0', 'row 1']);
    });
  });

  it('keeps the loading skeleton the same between reads', async () => {
    // A new skeleton per read resets the page index on every render, which
    // re-renders the table again: an endless microtask loop that freezes the page.
    const wrapper = await mountTable({ loading: true });
    const table = tableOf(wrapper);
    expect(table.options.data).toHaveLength(30);
    expect(table.options.data).toBe(table.options.data);
    expect(table.options.columns).toBe(table.options.columns);
  });
});

describe('TableView — client mode loading', () => {
  const mountLoading = async (initial: Record<string, unknown> = {}) => {
    const props = ref<Record<string, unknown>>({ loading: true, ...initial });
    const Host = defineComponent({
      setup: () => () =>
        h(TableView<Row, unknown>, {
          columns,
          data: [],
          mode: TableMode.Simple,
          ...props.value,
        }),
    });
    const wrapper = await mountWithContext(Host);
    const set = async (next: Record<string, unknown>) => {
      props.value = { ...props.value, ...next };
      await nextTick();
    };
    const skeletons = () => wrapper.findAll('tbody [data-slot="skeleton"]');
    const busy = () => wrapper.find('[aria-busy="true"]').exists();
    return { wrapper, set, skeletons, busy };
  };

  it('shows skeletons until the first load is done, even with rows', async () => {
    const t = await mountLoading({ data: rows });
    expect(t.skeletons().length).toBeGreaterThan(0);
    expect(names(t.wrapper)).toEqual([]);
    expect(t.busy()).toBe(false);

    await t.set({ loading: false });
    expect(t.skeletons()).toHaveLength(0);
    expect(names(t.wrapper)).toEqual(['b', 'a', 'c']);
  });

  it('keeps the rows from before a reload until it is done', async () => {
    const t = await mountLoading({ data: rows, loading: false });

    // The parent's filter is already on, with only part of its data.
    await t.set({ loading: true, data: [], filtered: true });
    expect(names(t.wrapper)).toEqual(['b', 'a', 'c']);
    expect(t.skeletons()).toHaveLength(0);
    expect(t.busy()).toBe(true);

    await t.set({ data: rows.slice(0, 1) });
    expect(names(t.wrapper)).toEqual(['b', 'a', 'c']);

    await t.set({ loading: false, data: rows.slice(1) });
    expect(names(t.wrapper)).toEqual(['a', 'c']);
    expect(t.busy()).toBe(false);
  });

  it('dims the kept rows once the reload runs past the delay', async () => {
    const t = await mountLoading({ data: rows, loading: false });
    vi.useFakeTimers();
    try {
      await t.set({ loading: true });
      expect(t.wrapper.find('table').classes()).not.toContain('opacity-60');
      vi.advanceTimersByTime(200);
      await nextTick();
      expect(t.wrapper.find('table').classes()).toContain('opacity-60');
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['an empty list', {}],
    ['a failed load', { error: true }],
    ['a failed load with a filter on', { error: true, filtered: true }],
  ])('shows skeletons again when %s reloads', async (_, props) => {
    const t = await mountLoading({ loading: false, ...props });
    expect(t.skeletons()).toHaveLength(0);
    await t.set({ loading: true, error: false });
    expect(t.skeletons().length).toBeGreaterThan(0);
  });

  it('keeps an empty filter result while the next filter loads', async () => {
    const t = await mountLoading({ loading: false, filtered: true });
    await t.set({ loading: true });
    expect(t.skeletons()).toHaveLength(0);
    expect(t.wrapper.text()).toContain('no_entity_found');
    expect(t.busy()).toBe(true);
  });
});

describe('TableView — saved columns', () => {
  // useUserRouteStorage: `${prefix}-${userId}${path}`, no user and route `/` here
  const save = (prefix: string, value: unknown) =>
    localStorage.setItem(`${prefix}-default/`, JSON.stringify(value));
  const mountAdvanced = (props: Record<string, unknown> = {}) =>
    mountTable({ mode: TableMode.Advanced, initVisibilityState: {}, ...props });

  afterEach(() => localStorage.clear());

  it('keeps a saved hidden column hidden over a new default', async () => {
    save('geins-cols', { name: false });
    const wrapper = await mountAdvanced();
    expect(names(wrapper)).toEqual([]);
  });

  it('resets saved columns to the defaults once columnsVersion is bumped', async () => {
    save('geins-cols', { name: false });
    save('geins-order', ['select', 'actions']);
    const wrapper = await mountAdvanced({ columnsVersion: 2 });
    expect(names(wrapper)).toEqual(['b', 'a', 'c']);
    expect(tableOf(wrapper).getState().columnOrder).toEqual([]);
  });

  it('keeps column changes for the next visit', async () => {
    const table = tableOf(await mountAdvanced());
    table.setColumnVisibility({ name: false });
    table.setColumnOrder(['name']);
    await nextTick();
    const next = await mountAdvanced();
    expect(names(next)).toEqual([]);
    expect(tableOf(next).getState().columnOrder).toEqual(['name']);
  });

  const defaultHiddenColumns: ColumnDef<Row>[] = columns.map((column) => ({
    ...column,
    meta: { type: 'default', defaultHidden: true },
  }));

  it('hides a defaultHidden column that saved columns from before it lack', async () => {
    save('geins-cols', { _id: false });
    const wrapper = await mountAdvanced({ columns: defaultHiddenColumns });
    expect(names(wrapper)).toEqual([]);
  });

  it('shows a defaultHidden column the user turned on', async () => {
    save('geins-cols', { name: true });
    const wrapper = await mountAdvanced({ columns: defaultHiddenColumns });
    expect(names(wrapper)).toEqual(['b', 'a', 'c']);
  });
});

describe('TableView — server mode selection', () => {
  const selectColumns: ColumnDef<Row>[] = [
    {
      id: 'select',
      header: ({ table }) =>
        h('input', {
          type: 'checkbox',
          'data-test': 'select-page',
          checked: table.getIsAllPageRowsSelected(),
          indeterminate: table.getIsSomePageRowsSelected(),
          onChange: (e: Event) =>
            table.toggleAllPageRowsSelected(
              (e.target as HTMLInputElement).checked,
            ),
        }),
      cell: ({ row }) =>
        h('input', {
          type: 'checkbox',
          'data-test': `select-${row.id}`,
          checked: row.getIsSelected(),
          onChange: (e: Event) =>
            row.toggleSelected((e.target as HTMLInputElement).checked),
        }),
    },
    ...columns,
  ];

  const page1: Row[] = [
    { _id: '1', name: 'a' },
    { _id: '2', name: 'b' },
    { _id: '3', name: 'c' },
  ];
  const page2: Row[] = [
    { _id: '4', name: 'd' },
    { _id: '5', name: 'e' },
  ];

  const mountServer = async (seed?: string[]) => {
    const data = ref(page1);
    const selectedIds = ref(seed);
    const selections: Row[][] = [];
    const idUpdates: string[][] = [];
    const tableRef = ref<{ clearSelection: () => void }>();
    const Host = defineComponent({
      setup: () => () =>
        h(TableView<Row, unknown>, {
          ref: tableRef,
          columns: selectColumns,
          data: data.value,
          mode: TableMode.Simple,
          dataSource: 'server',
          rowCount: 5,
          pagination: { pageIndex: 0, pageSize: 3 },
          selectedIds: selectedIds.value,
          onSelection: (selection: Row[]) => selections.push(selection),
          'onUpdate:selectedIds': (ids: string[]) => idUpdates.push(ids),
        }),
    });
    const wrapper = await mountWithContext(Host);
    const selectedCount = () =>
      wrapper.findComponent({ name: 'TablePagination' }).props('selectedCount');
    return {
      wrapper,
      data,
      selectedIds,
      selections,
      idUpdates,
      tableRef,
      selectedCount,
    };
  };

  const ids = (selection: Row[] | undefined) => selection?.map((r) => r._id);

  it('keeps rows selected on earlier pages', async () => {
    const t = await mountServer();
    await t.wrapper.find('[data-test="select-1"]').setValue(true);
    t.data.value = page2;
    await nextTick();
    await t.wrapper.find('[data-test="select-4"]').setValue(true);

    expect(ids(t.selections.at(-1))).toEqual(['1', '4']);
    expect(t.idUpdates.at(-1)).toEqual(['1', '4']);
    expect(t.selectedCount()).toBe(2);
  });

  it('counts seeded ids before their rows load, and emits them once they do', async () => {
    const t = await mountServer(['4']);
    expect(t.selectedCount()).toBe(1);
    expect(t.selections).toHaveLength(0);

    t.data.value = page2;
    await nextTick();
    expect(ids(t.selections.at(-1))).toEqual(['4']);
    expect(
      (t.wrapper.find('[data-test="select-4"]').element as HTMLInputElement)
        .checked,
    ).toBe(true);
  });

  it('deselects a row that is not loaded via selectedIds', async () => {
    const t = await mountServer(['1', '4']);
    t.selectedIds.value = ['1'];
    await nextTick();
    expect(t.selectedCount()).toBe(1);

    t.data.value = page2;
    await nextTick();
    expect(
      (t.wrapper.find('[data-test="select-4"]').element as HTMLInputElement)
        .checked,
    ).toBe(false);
  });

  it('marks the header partial while only some page rows are selected', async () => {
    const t = await mountServer(['4']);
    const header = () =>
      t.wrapper.find('[data-test="select-page"]').element as HTMLInputElement;
    expect(header().indeterminate).toBe(false);

    await t.wrapper.find('[data-test="select-1"]').setValue(true);
    expect(header().indeterminate).toBe(true);
    expect(header().checked).toBe(false);
  });

  it('toggles only the current page from the header checkbox', async () => {
    const t = await mountServer(['4']);
    await t.wrapper.find('[data-test="select-page"]').setValue(true);
    expect(t.idUpdates.at(-1)).toEqual(['4', '1', '2', '3']);
    expect(ids(t.selections.at(-1))).toEqual(['1', '2', '3']);

    await t.wrapper.find('[data-test="select-page"]').setValue(false);
    expect(t.idUpdates.at(-1)).toEqual(['4']);
    expect(t.selectedCount()).toBe(1);
  });

  it('clears the whole selection via clearSelection()', async () => {
    const t = await mountServer(['1', '4']);
    t.tableRef.value?.clearSelection();
    await nextTick();
    expect(t.idUpdates.at(-1)).toEqual([]);
    expect(t.selectedCount()).toBe(0);
  });
});

describe('TableView — select column', () => {
  interface TreeRow {
    _id: string;
    name: string;
    skus?: TreeRow[];
  }

  const mountSelectable = async (
    data: TreeRow[],
    props: Record<string, unknown> = {},
    withActions = false,
    plugins: Plugin[] = [],
  ) => {
    const selections: TreeRow[][] = [];
    const Host = defineComponent({
      setup: () => {
        const { getColumns, orderAndFilterColumns, addActionsColumn } =
          useColumns<TreeRow>();
        const selectColumns = orderAndFilterColumns(
          getColumns(data, { selectable: true }),
          ['select', 'name'],
        );
        if (withActions) addActionsColumn(selectColumns, {}, 'delete');
        return () =>
          h(TableView<TreeRow, unknown>, {
            columns: selectColumns,
            data,
            mode: TableMode.Simple,
            onSelection: (selection: TreeRow[]) => selections.push(selection),
            ...props,
          });
      },
    });
    const wrapper = await mountWithContext(Host, { global: { plugins } });
    const checkboxes = () => wrapper.findAll('table [data-slot="checkbox"]');
    const states = () => checkboxes().map((c) => c.attributes('data-state'));
    const disabled = () =>
      checkboxes().map((c) => c.attributes('disabled') !== undefined);
    return { wrapper, checkboxes, states, disabled, selections };
  };

  it('tints the sticky cells at both ends of a selected row', async () => {
    const t = await mountSelectable(rows, { selectedIds: ['1'] }, true);
    const stickyFills = (selector: string) =>
      t.wrapper
        .findAll(`tbody ${selector} td.sticky`)
        .map((cell) => (cell.classes('bg-card') ? 'card' : 'tint'));

    expect(stickyFills('tr[data-state="selected"]')).toEqual(['tint', 'tint']);
    expect(stickyFills('tr:not([data-state])')).toEqual(Array(4).fill('card'));
  });

  it('keeps a locked row as it is when the header selects and clears', async () => {
    // Row order: b (2), a (1), c (3); a is locked and selected.
    const t = await mountSelectable(rows, {
      canSelectRow: (row: TreeRow) => row._id !== '1',
      selectedIds: ['1'],
    });
    expect(t.states()).toEqual([
      'unchecked',
      'unchecked',
      'checked',
      'unchecked',
    ]);
    expect(t.disabled()).toEqual([false, false, true, false]);

    await t.checkboxes()[0]!.trigger('click');
    expect(t.states()).toEqual(['checked', 'checked', 'checked', 'checked']);
    expect(t.selections.at(-1)?.map((r) => r._id)).toEqual(['2', '1', '3']);

    await t.checkboxes()[0]!.trigger('click');
    expect(t.states()).toEqual([
      'unchecked',
      'unchecked',
      'checked',
      'unchecked',
    ]);
    expect(t.selections.at(-1)?.map((r) => r._id)).toEqual(['1']);
  });

  it('selects nothing on the rows a reload keeps', async () => {
    const loading = ref(false);
    const t = await mountSelectable(rows, {
      get loading() {
        return loading.value;
      },
    });
    loading.value = true;
    await nextTick();
    await t.checkboxes()[1]!.trigger('click');
    expect(t.selections).toEqual([]);
    expect(t.states()).toEqual(Array(4).fill('unchecked'));

    loading.value = false;
    await nextTick();
    await t.checkboxes()[1]!.trigger('click');
    expect(t.selections.at(-1)?.map((r) => r._id)).toEqual(['2']);
  });

  it('leaves locked rows out of the row count, ticked or not', async () => {
    // The test app loads no locale files, so a message would render as its key.
    const i18n = createI18n({
      legacy: false,
      locale: 'en',
      messages: { en: { rows_selected: '{selected} of {total}' }, sv: {} },
    });
    const rowCount = (wrapper: Wrapper) =>
      wrapper.findComponent({ name: 'TablePagination' }).text();

    const locked = await mountSelectable(
      rows,
      {
        canSelectRow: (row: TreeRow) => row._id !== '1',
        selectedIds: ['1', '2'],
      },
      false,
      [i18n],
    );
    expect(rowCount(locked.wrapper)).toContain('1 of 2');

    const open = await mountSelectable(
      rows,
      { selectedIds: ['1', '2'] },
      false,
      [i18n],
    );
    expect(rowCount(open.wrapper)).toContain('2 of 3');
  });

  it('disables the header when every row is locked', async () => {
    const t = await mountSelectable(rows, { canSelectRow: () => false });
    expect(t.disabled()).toEqual([true, true, true, true]);
  });

  it('shows the header as partial, then selects the whole page', async () => {
    const t = await mountSelectable(rows);
    await t.checkboxes()[1]!.trigger('click');
    expect(t.states()[0]).toBe('indeterminate');

    await t.checkboxes()[0]!.trigger('click');
    expect(t.states()).toEqual(['checked', 'checked', 'checked', 'checked']);
  });

  it('derives parent rows from their sub-rows and toggles them all', async () => {
    const tree: TreeRow[] = [
      {
        _id: 'p',
        name: 'p',
        skus: [
          { _id: 's1', name: 's1' },
          { _id: 's2', name: 's2' },
        ],
      },
    ];
    const t = await mountSelectable(tree, {
      enableExpanding: true,
      getSubRows: (row: TreeRow) => row.skus,
      selectedIds: ['s1'],
    });
    const parent = () => t.checkboxes()[1]!;
    expect(parent().attributes('data-state')).toBe('indeterminate');

    await parent().trigger('click');
    expect(parent().attributes('data-state')).toBe('checked');
    expect(t.selections.at(-1)?.map((r) => r._id)).toEqual(['s1', 's2']);

    await parent().trigger('click');
    expect(parent().attributes('data-state')).toBe('unchecked');
    expect(t.selections.at(-1)).toEqual([]);
  });
});
