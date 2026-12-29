// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { createTooltip, tooltipNames } from '../tooltip';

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
    expect(result.contentValue).toEqual([]);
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
    expect(result.contentValue).toEqual(['A', 'B']);
  });

  it('returns empty contentValue when no formatter is provided', () => {
    const result = createTooltip({
      items: ['a', 'b'],
      entityKey: 'products',
      t,
    });
    expect(result.contentValue).toEqual([]);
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
        contentValue: ['A', 'B'],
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
        contentValue: [],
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
        contentValue: [],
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
          contentValue: [],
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
    expect(result.contentValue).toEqual(['only']);
  });
});

describe('tooltipNames', () => {
  const names = Array.from({ length: 12 }, (_, i) => `Company ${i + 1}`);

  it('lists the first 10 and counts the rest', () => {
    const { text, more } = tooltipNames(names);
    expect(text.startsWith('Company 1, Company 2, ')).toBe(true);
    expect(text.endsWith('Company 10')).toBe(true);
    expect(more).toBe(2);
  });

  it('counts from the total when the names are only the first ones', () => {
    expect(tooltipNames(names, 312).more).toBe(302);
  });

  it('lists up to 10 names in full, trimmed', () => {
    expect(tooltipNames(names.slice(0, 10)).more).toBe(0);
    expect(tooltipNames(['Oy ', 'Nord, SIA'])).toEqual({
      text: 'Oy, Nord, SIA',
      more: 0,
    });
  });
});
