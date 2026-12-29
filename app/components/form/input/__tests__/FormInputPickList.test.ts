import { describe, expect, it } from 'vitest';
import type { PickListOption } from '#shared/types';
import { mountWithContext } from '../../../../../test/helpers';
import FormInputPickList from '../FormInputPickList.vue';

// Texts are i18n keys here: the test setup loads no messages.
const options: PickListOption[] = [
  { value: 'ada', label: 'Ada Lovelace', description: 'ada@example.com' },
  { value: 'bo', label: 'Bo Ek', description: 'bo@north.se' },
  { value: 'cy', label: 'Cy Berg', description: 'cy@north.se' },
  { value: 'di', label: 'Di Holm', locked: true, note: 'Already added' },
];

const mountList = (props: Record<string, unknown> = {}) =>
  mountWithContext(FormInputPickList, {
    props: { options, entityKey: 'user', ...props },
  });
type List = Awaited<ReturnType<typeof mountList>>;

const all = (list: List) =>
  list.find('[data-test="pick-list-all"] [role="checkbox"]');
const rows = (list: List) => list.findAll('[data-test="pick-list-option"]');
const labels = (list: List) =>
  rows(list).map((row) => row.find('span span').text());
const box = (list: List, label: string) => {
  const row = rows(list).find((r) => r.text().includes(label));
  if (!row) throw new Error(`option "${label}" not found`);
  return row.find('[role="checkbox"]');
};
const search = (list: List, term: string) => list.find('input').setValue(term);
const model = (list: List) => list.emitted('update:modelValue')?.at(-1)?.[0];

describe('FormInputPickList', () => {
  it('picks and drops one option at a time', async () => {
    const list = await mountList();
    await box(list, 'Ada').trigger('click');
    await box(list, 'Bo').trigger('click');
    expect(model(list)).toEqual(['ada', 'bo']);

    await box(list, 'Ada').trigger('click');
    expect(model(list)).toEqual(['bo']);
  });

  it('picks and drops them all, except the locked ones', async () => {
    const list = await mountList();
    await all(list).trigger('click');
    expect(model(list)).toEqual(['ada', 'bo', 'cy']);
    expect(all(list).attributes('aria-checked')).toBe('true');

    await all(list).trigger('click');
    expect(model(list)).toEqual([]);
  });

  it('picks the rest when only some are picked', async () => {
    const list = await mountList({ modelValue: ['bo'] });
    expect(all(list).attributes('aria-checked')).toBe('mixed');
    await all(list).trigger('click');
    expect(model(list)).toEqual(['bo', 'ada', 'cy']);
  });

  it('shows a locked option ticked and disabled, with its note', async () => {
    const list = await mountList();
    const locked = box(list, 'Di Holm');
    expect(locked.attributes('aria-checked')).toBe('true');
    expect(locked.attributes('disabled')).toBeDefined();
    expect(list.text()).toContain('Already added');
  });

  it('searches the label and the second line, case ignored', async () => {
    const list = await mountList();
    await search(list, 'ada LOVE');
    expect(labels(list)).toEqual(['Ada Lovelace']);
    await search(list, ' NORTH ');
    expect(labels(list)).toEqual(['Bo Ek', 'Cy Berg']);
  });

  it('picks and drops only what the search shows', async () => {
    const list = await mountList({ modelValue: ['ada'] });
    await search(list, 'north');
    expect(all(list).attributes('aria-checked')).toBe('false');
    await all(list).trigger('click');
    expect(model(list)).toEqual(['ada', 'bo', 'cy']);

    await all(list).trigger('click');
    expect(model(list)).toEqual(['ada']);
  });

  it('has nothing to pick when the search finds nothing', async () => {
    const list = await mountList();
    await search(list, 'nobody');
    expect(rows(list)).toHaveLength(0);
    expect(list.text()).toContain('no_entity_found');
    expect(all(list).attributes('disabled')).toBeDefined();
  });

  it('says so when it is empty or every option is locked', async () => {
    const locked = options.filter((option) => option.locked);
    const empty = await mountList({ options: [], emptyText: 'Nobody yet' });
    expect(empty.text()).toBe('Nobody yet');

    const allLocked = await mountList({
      options: locked,
      allLockedText: 'Everyone is in',
    });
    expect(allLocked.text()).toBe('Everyone is in');

    const listed = await mountList({ options: locked });
    expect(labels(listed)).toEqual(['Di Holm']);
  });

  it('offers only Retry after a failed load', async () => {
    const list = await mountList({ error: true });
    expect(list.text()).not.toContain('Ada');
    await list.find('button').trigger('click');
    expect(list.emitted('retry')).toHaveLength(1);
  });
});
