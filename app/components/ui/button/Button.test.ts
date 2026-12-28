import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, vShow, withDirectives } from 'vue';
import { mountWithContext, pressEnterInForm } from '../../../../test/helpers';
import type { ColumnDef } from '@tanstack/vue-table';
import type { VNodeChild } from 'vue';
import {
  Button,
  ButtonIcon,
  ContentEditCard,
  ContentTextTooltip,
  Input,
  NuxtLink,
  TableCellDelete,
  TableHeaderSort,
  TableView,
  Tag,
} from '#components';

interface Row {
  _id: string;
  name: string;
}

const mountForm = (children: () => VNodeChild) =>
  mountWithContext(
    defineComponent(
      () => () =>
        h('form', { onSubmit: (e: Event) => e.preventDefault() }, [children()]),
    ),
  );

const table = (onSort: () => void) => {
  const columns: ColumnDef<Row>[] = [
    {
      id: 'name',
      accessorKey: 'name',
      header: ({ column }) =>
        h(TableHeaderSort<Row>, { column, title: 'Name', onClick: onSort }),
    },
  ];
  return h(TableView<Row, unknown>, {
    columns,
    data: [{ _id: '1', name: 'a' }],
    entityKey: 'sales_rep',
  });
};

describe('Button in a form', () => {
  // An open sub-page keeps the list card in the form, hidden, before its fields.
  it.each<[string, (press: () => void) => VNodeChild]>([
    [
      'the hidden header action',
      (press) =>
        withDirectives(
          h(
            ContentEditCard,
            { title: 'Sales reps', createMode: false },
            {
              'header-action': () =>
                h(ButtonIcon, { icon: 'new', onClick: press }, () => 'Add'),
            },
          ),
          [[vShow, false]],
        ),
    ],
    ['a sort header', (press) => table(press)],
    [
      'a row’s remove button',
      (press) =>
        h(TableCellDelete<Row>, {
          rowData: { _id: '1', name: 'a' },
          onDelete: press,
        }),
    ],
    [
      'a tag’s remove button',
      (press) => h(Tag, { removable: true, onRemove: press }),
    ],
    [
      'a tooltip trigger',
      (press) => h('div', { onClick: press }, h(ContentTextTooltip)),
    ],
  ])('Enter in a field does not press %s', async (_, part) => {
    const press = vi.fn();
    const wrapper = await mountForm(() => [part(press), h(Input)]);

    // A part that didn't render its button would pass without testing anything.
    expect(wrapper.find('form button').exists()).toBe(true);
    pressEnterInForm(wrapper);
    expect(press).not.toHaveBeenCalled();
  });

  it('Enter presses the button that asks for it, past the others', async () => {
    const other = vi.fn();
    const save = vi.fn();
    pressEnterInForm(
      await mountForm(() => [
        h(Button, { onClick: other }, () => 'Other'),
        h(Input),
        h(Button, { type: 'submit', onClick: save }, () => 'Save'),
      ]),
    );
    expect(other).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledOnce();
  });

  it.each([
    [1, { next: 1, create: 0 }],
    [2, { next: 0, create: 1 }],
  ])('Enter on step %i of a create page moves it on', async (step, pressed) => {
    const next = vi.fn();
    const create = vi.fn();
    const card = (cardStep: number) =>
      h(
        ContentEditCard,
        {
          title: 'Details',
          createMode: true,
          step: cardStep,
          currentStep: step,
          totalSteps: 2,
          onNext: next,
        },
        () => h(Input),
      );
    pressEnterInForm(
      await mountForm(() => [
        card(1),
        card(2),
        h(Button, { type: 'submit', onClick: create }, () => 'Create'),
      ]),
    );
    expect({
      next: next.mock.calls.length,
      create: create.mock.calls.length,
    }).toEqual(pressed);
  });

  it('puts no button type on a link', async () => {
    const wrapper = await mountForm(() =>
      h(Button, { asChild: true }, () => h(NuxtLink, { to: '/' }, () => 'x')),
    );
    expect(wrapper.find('a').attributes('type')).toBeUndefined();
  });
});
