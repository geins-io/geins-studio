/* eslint-disable import/order, import/first */
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SalesRepPick } from '#shared/types';
import { mountWithContext } from '../../../../test/helpers';

const { customerApi } = vi.hoisted(() => ({
  customerApi: { company: { get: vi.fn() } },
}));

mockNuxtImport('useGeinsRepository', () => () => ({ customerApi }));

import SalesOrganizationRepDialogAdd from '../SalesOrganizationRepDialogAdd.vue';

// Texts are i18n keys here: the test setup loads no messages.
// DialogContent teleports to document.body; render it inline so the wrapper
// can reach it.
const stubs = { DialogContent: { template: '<div><slot /></div>' } };

const pick = (key: string, taken = false): SalesRepPick => ({
  key,
  name: `Name ${key}`,
  email: `${key}@example.com`,
  taken,
});

const mountDialog = (props: Record<string, unknown> = {}) =>
  mountWithContext(SalesOrganizationRepDialogAdd, {
    props: {
      open: true,
      organizationName: 'North',
      companyId: 'c1',
      companyName: 'Nordic Supply',
      takenEmails: new Set<string>(),
      studioUsers: [],
      ...props,
    },
    global: { stubs },
  });
type Dialog = Awaited<ReturnType<typeof mountDialog>>;

const button = (dialog: Dialog, text: string) => {
  const match = dialog.findAll('button').find((b) => b.text().includes(text));
  if (!match) throw new Error(`button "${text}" not found`);
  return match;
};
const choose = async (dialog: Dialog, way: string) => {
  await button(dialog, way).trigger('click');
  await flushPromises();
};
const option = (dialog: Dialog, name: string) => {
  const match = dialog
    .findAll('[data-test="pick-list-option"]')
    .find((o) => o.text().includes(name));
  if (!match) throw new Error(`option "${name}" not found`);
  return match;
};
const tick = (dialog: Dialog, name: string) =>
  option(dialog, name).find('[role="checkbox"]').trigger('click');

describe('SalesOrganizationRepDialogAdd', () => {
  beforeEach(() => {
    customerApi.company.get.mockReset().mockResolvedValue({ buyers: [] });
  });

  it('picks every Studio user but those already a rep', async () => {
    const dialog = await mountDialog({
      studioUsers: [pick('ada', true), pick('bo'), pick('cy')],
    });
    await choose(dialog, 'add_rep_studio');
    expect(option(dialog, 'Name ada').text()).toContain('add_rep_taken');
    expect(button(dialog, 'add_entity').attributes('disabled')).toBeDefined();

    await dialog
      .find('[data-test="pick-list-all"] [role="checkbox"]')
      .trigger('click');
    await button(dialog, 'add_nr_of_entity').trigger('click');
    expect(dialog.emitted('add-studio-users')).toEqual([[['bo', 'cy']]]);
  });

  it('emits the company people picked, with their details', async () => {
    customerApi.company.get.mockResolvedValue({
      buyers: [
        { _id: 'Ada@Example.com', firstName: 'Ada', lastName: 'Lovelace' },
        { _id: 'bo@example.com', firstName: 'Bo', lastName: 'Ek' },
      ],
    });
    const dialog = await mountDialog();
    await choose(dialog, 'add_rep_existing');
    await tick(dialog, 'Ada Lovelace');
    await button(dialog, 'add_entity').trigger('click');

    expect(dialog.emitted('add-people')).toEqual([
      [[expect.objectContaining({ email: 'Ada@Example.com', taken: false })]],
    ]);
  });

  it('offers nobody after a failed load, only Retry', async () => {
    const dialog = await mountDialog({
      studioUsers: [pick('ada')],
      studioUsersError: true,
    });
    await choose(dialog, 'add_rep_studio');
    expect(dialog.text()).not.toContain('Name ada');

    await button(dialog, 'retry').trigger('click');
    // Once when the way was picked, once for Retry.
    expect(dialog.emitted('load-studio-users')).toHaveLength(2);
  });

  it('says so when the list is empty or everyone is a rep already', async () => {
    const empty = await mountDialog();
    await choose(empty, 'add_rep_existing');
    expect(empty.text()).toContain('add_rep_nobody');

    const allTaken = await mountDialog({ studioUsers: [pick('ada', true)] });
    await choose(allTaken, 'add_rep_studio');
    expect(allTaken.text()).toContain('add_rep_studio_all_taken');
  });
});
