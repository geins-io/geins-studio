import { describe, it, expect } from 'vitest';
import { useColumns } from '../useColumns';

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
