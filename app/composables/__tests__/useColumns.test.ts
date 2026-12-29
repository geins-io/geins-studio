import { describe, it, expect } from 'vitest';
import { defineComponent, h } from 'vue';
import { TableMode } from '#shared/types';
import { mountWithContext } from '../../../test/helpers';
import { useColumns } from '../useColumns';
import type { ColumnDef } from '@tanstack/vue-table';
import { TableView } from '#components';

interface Row {
  _id: string;
  name: string;
  productCount: number;
}

const rows: Row[] = [{ _id: '1', name: 'Sweden', productCount: 3 }];

describe('getColumns columnSizes', () => {
  it('fixes the size of the named columns only', () => {
    const { getColumns } = useColumns<Row>();
    const columns = getColumns(rows, {
      includeColumns: ['name', 'productCount'],
      columnSizes: { productCount: 120 },
    });
    const byId = (id: string) => columns.find((column) => column.id === id);

    expect(byId('productCount')).toMatchObject({
      size: 120,
      minSize: 120,
      maxSize: 120,
    });
    expect(byId('name')).toMatchObject({ size: 0, minSize: 0, maxSize: 0 });
  });
});

describe('getColumns defaultColumns', () => {
  interface ApiRow {
    _id: string;
    name: string;
    salesDistrictId: string;
    sales: { repName: string };
    statusHistory: { status: string }[];
    tags: string[];
    tooltip: { text: string };
  }
  const apiRows: ApiRow[] = [
    {
      _id: '1',
      name: 'Acme',
      salesDistrictId: '3',
      sales: { repName: 'Ann' },
      statusHistory: [{ status: 'sent' }],
      tags: ['a', 'b'],
      tooltip: { text: '2 buyers' },
    },
  ];
  const metaOf = (columns: { id?: string; meta?: unknown }[], id: string) =>
    columns.find((column) => column.id === id)?.meta as
      | { defaultHidden?: boolean }
      | undefined;

  it('marks generated columns left out of defaultColumns as hidden', () => {
    const { getColumns } = useColumns<ApiRow>();
    const columns = getColumns(apiRows, {
      defaultColumns: ['_id', 'name'],
      columnTypes: { tooltip: 'tooltip' },
    });

    expect(metaOf(columns, 'name')?.defaultHidden).toBeUndefined();
    expect(metaOf(columns, 'salesDistrictId')?.defaultHidden).toBe(true);
    expect(metaOf(columns, 'tags')?.defaultHidden).toBe(true);
    expect(metaOf(columns, 'tooltip')?.defaultHidden).toBe(true);
  });

  it('leaves out unlisted object columns that have no column type', () => {
    const { getColumns } = useColumns<ApiRow>();
    const ids = getColumns(apiRows, {
      defaultColumns: ['_id', 'name'],
      columnTypes: { tooltip: 'tooltip' },
    }).map((column) => column.id);

    expect(ids).not.toContain('sales');
    expect(ids).not.toContain('statusHistory');
    expect(ids).toContain('tooltip');
  });

  it('leaves out an object column whose first row is null', () => {
    const { getColumns } = useColumns<{ name: string; sales: object | null }>();
    const ids = getColumns(
      [
        { name: 'Acme', sales: null },
        { name: 'Bolt', sales: { repName: 'Ann' } },
      ],
      { defaultColumns: ['name'] },
    ).map((column) => column.id);

    expect(ids).toEqual(['name']);
  });

  it('shows every column without defaultColumns', () => {
    const { getColumns } = useColumns<ApiRow>();
    const columns = getColumns(apiRows);

    expect(columns).toHaveLength(7);
    expect(columns.every((column) => !column.meta?.defaultHidden)).toBe(true);
  });
});

describe('locked rows', () => {
  interface GrantRow {
    _id: string;
    name: string;
    note: string;
    locked: boolean;
  }
  const grants: GrantRow[] = [
    { _id: '1', name: 'Nord', note: 'Own', locked: false },
    { _id: '2', name: 'Syd', note: 'Visma', locked: true },
  ];
  const reason = 'Maintained in Visma';
  const columnLocks = {
    name: (row: GrantRow) => (row.locked ? reason : undefined),
  };

  const mountColumns = async (
    build: (
      composable: ReturnType<typeof useColumns<GrantRow>>,
    ) => ColumnDef<GrantRow>[],
  ) => {
    const Host = defineComponent({
      setup: () => {
        const columns = build(useColumns<GrantRow>());
        return () =>
          h(TableView<GrantRow, unknown>, {
            columns,
            data: grants,
            mode: TableMode.Simple,
          });
      },
    });
    const wrapper = await mountWithContext(Host);
    return wrapper.findAll('tbody tr');
  };
  const lock = `[aria-label="${reason}"]`;

  it('puts the lock after the text of a locked row only', async () => {
    const [open, locked] = await mountColumns(({ getColumns }) =>
      getColumns(grants, { includeColumns: ['name', 'note'], columnLocks }),
    );
    expect(open!.find(lock).exists()).toBe(false);
    expect(locked!.findAll(lock)).toHaveLength(1);
    expect(locked!.find('td').find(lock).exists()).toBe(true);
    expect(locked!.find('td').text()).toBe('Syd');
  });

  it('keeps the link of a locked row, without an id column', async () => {
    const [open, locked] = await mountColumns(({ getColumns }) =>
      getColumns(grants, {
        includeColumns: ['name'],
        columnTypes: { name: 'link' },
        linkColumns: { name: { url: '/grants/{id}', idField: '_id' } },
        columnLocks,
      }),
    );
    expect(open!.find('a').attributes('href')).toBe('/grants/1');
    expect(open!.find(lock).exists()).toBe(false);
    expect(locked!.find('a').attributes('href')).toBe('/grants/2');
    expect(locked!.find(lock).exists()).toBe(true);
  });

  it('keeps the lock on a text cut off for its length', async () => {
    const [, locked] = await mountColumns(({ getColumns }) =>
      getColumns(grants, {
        includeColumns: ['name'],
        maxTextLength: 2,
        columnLocks,
      }),
    );
    expect(locked!.text()).toContain('Sy...');
    expect(locked!.find(lock).exists()).toBe(true);
  });

  it('disables and names the remove button per row', async () => {
    const removed: string[] = [];
    const [open, locked] = await mountColumns(
      ({ getColumns, addActionsColumn }) =>
        addActionsColumn(
          getColumns(grants, { includeColumns: ['name'] }),
          {
            disabled: ({ original }) => original.locked,
            ariaLabel: ({ original }) => `Remove ${original.name}`,
            onDelete: (row: GrantRow) => removed.push(row._id),
          },
          'delete',
        ),
    );
    const button = open!.find('[aria-label="Remove Nord"]');
    expect(button.attributes('disabled')).toBeUndefined();
    await button.trigger('click');
    expect(removed).toEqual(['1']);
    expect(
      locked!.find('[aria-label="Remove Syd"]').attributes('disabled'),
    ).toBeDefined();
  });

  it('gives every row the same plain disabled value', async () => {
    const trs = await mountColumns(({ getColumns, addActionsColumn }) =>
      addActionsColumn(
        getColumns(grants, { includeColumns: ['name'] }),
        { disabled: true, ariaLabel: 'Remove grant' },
        'delete',
      ),
    );
    expect(
      trs.map((tr) =>
        tr.find('[aria-label="Remove grant"]').attributes('disabled'),
      ),
    ).toEqual(['', '']);
  });
});
