// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { createTooltip } from '../tooltip';

const t = (
  key: string,
  _values?: Record<string, unknown>,
  _pluralCount?: number,
) => key;

describe('createTooltip', () => {
  it('returns disabled tooltip when items array is empty', () => {
    const result = createTooltip({ items: [], entityKey: 'products', t });
    expect(result.disabled).toBe(true);
    expect(result.displayValue).toBe('no_entity');
    expect(result.contentValue).toBe('');
  });

  it('returns disabled tooltip when items is undefined (default)', () => {
    const result = createTooltip({ entityKey: 'products', t });
    expect(result.disabled).toBe(true);
  });

  it('returns enabled tooltip with translation key when items exist', () => {
    const result = createTooltip({
      items: ['a', 'b', 'c'],
      entityKey: 'products',
      t,
    });
    expect(result.disabled).toBe(false);
    expect(result.displayValue).toBe('nr_of_entity');
  });

  it('uses custom formatter for content value', () => {
    const result = createTooltip({
      items: [{ name: 'A' }, { name: 'B' }],
      entityKey: 'products',
      formatter: (item) => item.name,
      t,
    });
    expect(result.contentValue).toBe('A, B');
  });

  it('returns empty contentValue when no formatter is provided', () => {
    const result = createTooltip({
      items: ['a', 'b'],
      entityKey: 'products',
      t,
    });
    expect(result.contentValue).toBe('');
  });

  it('uses custom emptyMessage when provided and items are empty', () => {
    const result = createTooltip({
      items: [],
      entityKey: 'products',
      emptyMessage: 'No products available',
      t,
    });
    expect(result.displayValue).toBe('No products available');
  });

  describe('with the API count', () => {
    const counted = (
      _key: string,
      values?: Record<string, unknown>,
      pluralCount?: number,
    ) => `${_key}:${values?.count ?? ''}:${pluralCount ?? ''}`;

    it('lists the names when they match the count', () => {
      const result = createTooltip({
        items: ['A', 'B'],
        count: 2,
        entityKey: 'district',
        formatter: (name) => name,
        t: counted,
      });
      expect(result).toEqual({
        disabled: false,
        displayValue: 'nr_of_entity:2:2',
        contentValue: 'A, B',
      });
    });

    it('shows the count without a hover when the names failed to load', () => {
      const result = createTooltip({
        count: 3,
        entityKey: 'district',
        formatter: (name: string) => name,
        t: counted,
      });
      expect(result).toEqual({
        disabled: true,
        displayValue: 'nr_of_entity:3:3',
        contentValue: '',
      });
    });

    it('shows the count without a hover when the names disagree with it', () => {
      const result = createTooltip({
        items: ['A', 'B'],
        count: 3,
        entityKey: 'district',
        formatter: (name) => name,
        t: counted,
      });
      expect(result).toEqual({
        disabled: true,
        displayValue: 'nr_of_entity:3:3',
        contentValue: '',
      });
    });

    it('says none when the count is 0, whatever the names say', () => {
      for (const items of [undefined, [], ['A']]) {
        const result = createTooltip({
          items,
          count: 0,
          entityKey: 'district',
          t: counted,
        });
        expect(result).toEqual({
          disabled: true,
          displayValue: 'no_entity::2',
          contentValue: '',
        });
      }
    });
  });

  it('handles single item with formatter', () => {
    const result = createTooltip({
      items: ['only'],
      entityKey: 'item',
      formatter: (i) => i,
      t,
    });
    expect(result.disabled).toBe(false);
    expect(result.contentValue).toBe('only');
  });
});
