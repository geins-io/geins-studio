import { mountSuspended } from '@nuxt/test-utils/runtime';
import { describe, it, expect } from 'vitest';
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
});
