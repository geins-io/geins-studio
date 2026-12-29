import { mountSuspended } from '@nuxt/test-utils/runtime';
import { describe, it, expect } from 'vitest';
import type { AuthAccounts, AuthFormMode } from '#shared/types';
import type { VueWrapper } from '@vue/test-utils';
import { AuthForm } from '#components';

describe('AuthForm', () => {
  it('can mount the component', async () => {
    const component = await mountSuspended(AuthForm, {
      props: {
        pending: false,
        showInvalid: false,
        mode: 'login',
      },
    });
    expect(component.find('form').exists()).toBe(true);
  });

  // A failure of the auth service, such as a refused DPoP proof (502), is not
  // the user's credentials or code.
  // The test env renders i18n keys, not messages.
  it.each([
    ['login', 'auth.invalid_credentials_title'],
    ['verify', 'auth.invalid_code_title'],
  ] as const)(
    'blames the service, not the input, in %s mode',
    async (mode, blame) => {
      const component = await mountSuspended(AuthForm, {
        props: { showInvalid: true, unavailable: true, mode },
      });
      expect(component.text()).toContain('auth.general_error_title');
      expect(component.text()).not.toContain(blame);
    },
  );

  it('blames the credentials without unavailable', async () => {
    const component = await mountSuspended(AuthForm, {
      props: { showInvalid: true, mode: 'login' },
    });
    expect(component.text()).toContain('auth.invalid_credentials_title');
  });

  // `Button` is type="button" unless told otherwise, and then neither a click
  // nor Enter submits.
  it.each(['login', 'forgot-password', 'reset-password'] as const)(
    'submits the %s form with its main button',
    async (mode) => {
      const component = await mountSuspended(AuthForm, { props: { mode } });
      const submit = component.findAll('form button[type="submit"]');
      expect(submit).toHaveLength(1);
      expect(submit[0]?.classes()).toContain('w-full');
    },
  );

  describe('verify step focus', () => {
    const mountAttached = (mode: AuthFormMode) =>
      mountSuspended(AuthForm, { props: { mode }, attachTo: document.body });

    const firstCodeBox = (component: VueWrapper) =>
      component.find('[data-slot="pin-input-slot"]').element;

    it('focuses the first code box when it opens on the step', async () => {
      const component = await mountAttached('verify');
      expect(document.activeElement).toBe(firstCodeBox(component));
      component.unmount();
    });

    it('focuses the first code box each time the step opens', async () => {
      const component = await mountAttached('login');
      await component.setProps({ mode: 'verify' });
      expect(document.activeElement).toBe(firstCodeBox(component));

      await component.setProps({ mode: 'login' });
      await component.setProps({ mode: 'verify' });
      expect(document.activeElement).toBe(firstCodeBox(component));
      component.unmount();
    });
  });

  describe('account search', () => {
    const names = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta'];
    const accountsOf = (count: number): AuthAccounts[] =>
      names.slice(0, count).map((name) => ({
        accountKey: name.toLowerCase(),
        name,
        roles: [],
      }));
    const mountPicker = (count: number) =>
      mountSuspended(AuthForm, {
        props: { mode: 'account', accounts: accountsOf(count) },
      });
    const listed = (component: VueWrapper) =>
      component.findAll('li button').map((button) => button.text());

    it('shows the search only above 5 accounts', async () => {
      const five = await mountPicker(5);
      expect(five.find('input[type="search"]').exists()).toBe(false);

      const six = await mountPicker(6);
      expect(six.find('input[type="search"]').exists()).toBe(true);
    });

    it('focuses the search when the step opens and after a refused pick', async () => {
      const component = await mountSuspended(AuthForm, {
        props: { mode: 'login', accounts: accountsOf(6) },
        attachTo: document.body,
      });
      const search = () => component.find('input[type="search"]').element;
      await component.setProps({ mode: 'account' });
      expect(document.activeElement).toBe(search());

      await component.setProps({ loading: true });
      await component.setProps({ loading: false });
      expect(document.activeElement).toBe(search());
      component.unmount();
    });

    it('filters by name, ignoring case and surrounding spaces', async () => {
      const component = await mountPicker(6);
      await component.find('input[type="search"]').setValue(' ETA ');
      expect(listed(component)).toEqual(['Beta', 'Zeta']);
    });

    it('shows the empty text without matches', async () => {
      const component = await mountPicker(6);
      await component.find('input[type="search"]').setValue('nothing');
      expect(listed(component)).toEqual([]);
      expect(component.text()).toContain('no_entity_found');
    });

    // A refused account is reloaded out of the list, which can hide the field.
    it('lists every account once the search is gone', async () => {
      const component = await mountPicker(6);
      await component.find('input[type="search"]').setValue('zeta');
      await component.setProps({ accounts: accountsOf(5) });
      expect(listed(component)).toHaveLength(5);
    });
  });
});
