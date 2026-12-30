import { mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { describe, it, expect, afterEach, vi } from 'vitest';
import type { AddressUpdate } from '#shared/types';
import ContentEditAddressPanel from '../ContentEditAddressPanel.vue';

// The city is empty on purpose: the ERP can leave a required field out.
const ERP_ADDRESS: AddressUpdate = {
  _id: 'a1',
  addressType: 'shipping',
  addressReferenceId: 'ref-1',
  addressLine1: 'Industrigatan 12',
  addressLine3: 'Gate 4',
  careOf: 'Reception',
  company: 'Acme',
  zip: '111 22',
  city: '',
  country: 'SE',
  email: 'old@example.com',
  readOnly: true,
  source: 'monitor',
};

// The Sheet teleports to <body>, so its content is read from there. Texts are i18n keys.
const input = (autocomplete: string) =>
  document.querySelector<HTMLInputElement>(
    `input[autocomplete="${autocomplete}"]`,
  );
const button = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (el) => el.textContent?.trim() === text,
  );

let panel: Awaited<ReturnType<typeof openPanel>> | undefined;
afterEach(() => {
  panel?.unmount();
  panel = undefined;
});

async function openPanel(address: AddressUpdate) {
  const wrapper = await mountSuspended(ContentEditAddressPanel, {
    props: { address },
    slots: { default: () => h('button', { id: 'open' }, 'Open') },
  });
  await wrapper.find('#open').trigger('click');
  await flushPromises();
  return wrapper;
}

async function saveWithEmail(email: string) {
  const field = input('undefined email')!;
  field.value = email;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await flushPromises();
  button('update_entity')!.click();
  await flushPromises();
}

describe('ContentEditAddressPanel', () => {
  it('locks an ERP address, says why and offers no delete', async () => {
    panel = await openPanel(ERP_ADDRESS);

    expect(document.body.textContent).toContain(
      'customers.address_locked_title',
    );
    for (const name of ['organization', 'address-line1', 'postal-code']) {
      expect(input(`undefined ${name}`)).toBeNull();
    }
    expect(input('undefined email')).not.toBeNull();
    expect(input('undefined given-name')).not.toBeNull();
    expect(button('delete')).toBeUndefined();
  });

  it('saves an email change on an ERP address with an empty locked field', async () => {
    panel = await openPanel(ERP_ADDRESS);
    await saveWithEmail('new@example.com');

    await vi.waitFor(() => expect(panel?.emitted('save')).toHaveLength(1));
    expect(panel.emitted('save')).toEqual([
      [{ ...ERP_ADDRESS, email: 'new@example.com' }],
    ]);
  });

  it('saves when the API answered null for an empty field', async () => {
    // The API's nullable fields, which the shared type doesn't show.
    const address = JSON.parse(
      JSON.stringify({ ...ERP_ADDRESS, phone: null, firstName: null }),
    );
    panel = await openPanel(address);
    await saveWithEmail('new@example.com');

    await vi.waitFor(() => expect(panel?.emitted('save')).toHaveLength(1));
  });

  it('saves without a company and without names', async () => {
    const address = { ...ERP_ADDRESS, readOnly: false, city: 'Oslo' };
    panel = await openPanel({ ...address, company: '' });
    await saveWithEmail('new@example.com');

    await vi.waitFor(() => expect(panel?.emitted('save')).toHaveLength(1));
    expect(panel.emitted('save')).toEqual([
      [{ ...address, company: '', email: 'new@example.com' }],
    ]);
  });

  it('still requires the address fields the user can edit', async () => {
    panel = await openPanel({ ...ERP_ADDRESS, readOnly: false });
    await saveWithEmail('new@example.com');

    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('form.field_required'),
    );
    expect(panel.emitted('save')).toBeUndefined();
    expect(button('delete')).toBeDefined();
  });
});
