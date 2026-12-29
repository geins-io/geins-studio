import { mountSuspended } from '@nuxt/test-utils/runtime';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import PanelEdit from '../../../panel/PanelEdit.vue';
import FormInputCombobox from '../FormInputCombobox.vue';

const REPS = [
  { _id: 'anna@acme.se', name: 'Anna Berg' },
  { _id: 'erik@acme.se', name: 'Erik Lund' },
];

// The panel, the list and reka's focus handling all settle over a few ticks
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

let mounted: { unmount: () => void } | undefined;
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
});

const panel = () => document.querySelector('[data-slot="sheet-content"]');
const list = () => document.querySelector('[data-combobox-list]');
const field = () => document.querySelector<HTMLInputElement>('#rep')!;
const pressEscape = () =>
  field().dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  );

async function openPanelWithField() {
  const open = ref(false);
  const text = ref<string | null>('');
  mounted = await mountSuspended(
    defineComponent({
      setup: () => () =>
        h(
          PanelEdit,
          {
            title: 'Change',
            open: open.value,
            'onUpdate:open': (value: boolean) => {
              open.value = value;
            },
          },
          () =>
            h(FormInputCombobox, {
              id: 'rep',
              entityKey: 'sales_rep',
              dataSet: REPS,
              modelValue: text.value,
              'onUpdate:modelValue': (value: string | null) => {
                text.value = value;
              },
            }),
        ),
    }),
    { attachTo: document.body },
  );
  open.value = true;
  await settle();
  return { text };
}

describe('FormInputCombobox in a panel', () => {
  it('keeps its list closed when the opening panel focuses it', async () => {
    await openPanelWithField();
    expect(document.activeElement).toBe(field());
    expect(list()).toBeNull();

    field().click();
    await settle();
    expect(list()).not.toBeNull();
  });

  it('still opens its list when the user focuses it later', async () => {
    await openPanelWithField();
    field().blur();
    field().focus();
    await settle();
    expect(list()).not.toBeNull();
  });

  it('closes the list on Escape before the panel', async () => {
    await openPanelWithField();
    field().click();
    await settle();

    pressEscape();
    await settle();
    expect(list()).toBeNull();
    expect(panel()).not.toBeNull();

    pressEscape();
    await settle();
    expect(panel()).toBeNull();
  });

  it('keeps focus in the field after a suggestion is picked', async () => {
    const { text } = await openPanelWithField();
    field().click();
    await settle();
    [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      .find((row) => row.textContent?.includes('Erik Lund'))
      ?.click();
    await settle();

    expect(text.value).toBe('Erik Lund');
    expect(list()).toBeNull();
    expect(document.activeElement).toBe(field());
  });
});
