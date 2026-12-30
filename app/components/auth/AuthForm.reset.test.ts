import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VueWrapper } from '@vue/test-utils';
import { AuthForm } from '#components';

const { password } = vi.hoisted(() => ({
  password: {
    beginRestore: vi.fn(),
    restoreWithCode: vi.fn(),
    restore: vi.fn(),
  },
}));

mockNuxtImport('useGeinsRepository', () => () => ({ userApi: { password } }));

const EMAIL = 'user@example.com';
const PASSWORD = 'Secret123';

// vee-validate debounces validation, so a submit takes more than one flush.
const settle = async () => {
  await vi.advanceTimersByTimeAsync(50);
  await flushPromises();
};

let component: VueWrapper;

const mountForm = async (props: Record<string, unknown>) => {
  component = await mountSuspended(AuthForm, {
    props: { mode: 'forgot-password', ...props },
    attachTo: document.body,
  });
};
const submit = async () => {
  await component.find('form').trigger('submit');
  await settle();
};
const requestCode = async (email = EMAIL) => {
  await component.find('input[type="email"]').setValue(email);
  await submit();
};
const cells = () => component.findAll('[data-slot="pin-input-slot"]');
const paste = async (text: string) => {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.assign(event, { clipboardData: { getData: () => text } });
  cells()[0]!.element.dispatchEvent(event);
  await settle();
};
const fillPasswords = async () => {
  for (const input of component.findAll('input[type="password"]')) {
    await input.setValue(PASSWORD);
  }
};
const submitCode = async (code = 'abcd-2345') => {
  await paste(code);
  await fillPasswords();
  await submit();
};
const resendButton = () =>
  component
    .findAll('button')
    .find((button) => button.text().startsWith('auth.resend_reset_code'))!;

describe('AuthForm password reset', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'setInterval'] });
    password.beginRestore.mockReset().mockResolvedValue({ requestId: 'r1' });
    password.restoreWithCode.mockReset().mockResolvedValue(undefined);
    password.restore.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    component.unmount();
    vi.useRealTimers();
  });

  it('resets with the emailed code, pasted with a hyphen', async () => {
    await mountForm({});
    await requestCode();
    expect(password.beginRestore.mock.calls[0]!.slice(0, 2)).toEqual([
      EMAIL,
      undefined,
    ]);
    expect(cells()).toHaveLength(8);
    expect(document.activeElement).toBe(cells()[0]!.element);

    await submitCode();
    expect(password.restoreWithCode.mock.calls[0]![0]).toEqual({
      username: EMAIL,
      requestId: 'r1',
      code: 'ABCD2345',
      newPassword: PASSWORD,
    });
    expect(component.text()).toContain('auth.password_reset_success_title');
    const inputs = component.findAll('form input:not([tabindex="-1"])');
    expect(inputs).toHaveLength(10);
    for (const control of [...inputs, ...component.findAll('form button')]) {
      expect(control.attributes('disabled')).toBeDefined();
    }
  });

  it('asks for the password once the code is filled in', async () => {
    const passwords = () => component.findAll('input[type="password"]');
    password.restoreWithCode.mockRejectedValueOnce({ status: 404 });
    await mountForm({});
    await requestCode();
    expect(passwords()).toHaveLength(0);

    await paste('ABCD2345');
    expect(passwords()).toHaveLength(2);
    expect(document.activeElement).toBe(passwords()[0]!.element);

    // A wrong code clears the code, not the passwords.
    await fillPasswords();
    await submit();
    expect((passwords()[0]!.element as HTMLInputElement).value).toBe(PASSWORD);
  });

  // vee-validate keeps errors for fields in the schema that aren't rendered,
  // and shows them the moment the fields mount.
  it('never shows the password fields as invalid when they appear', async () => {
    await mountForm({});
    await requestCode();
    let flashed = false;
    const observer = new MutationObserver(() => {
      flashed ||= component.find('[data-error="true"]').exists();
    });
    observer.observe(component.element, {
      subtree: true,
      childList: true,
      attributes: true,
    });
    await paste('ABCD2345');
    observer.disconnect();
    expect(component.findAll('input[type="password"]')).toHaveLength(2);
    expect(flashed).toBe(false);
  });

  it('takes a code that autofill puts in one cell', async () => {
    await mountForm({});
    await requestCode();
    await cells()[0]!.setValue('abcd-2345');
    await settle();
    const values = cells().map((c) => (c.element as HTMLInputElement).value);
    expect(values.join('')).toBe('ABCD2345');
  });

  it('skips a typed separator', async () => {
    await mountForm({});
    await requestCode();
    const type = (data: string) =>
      cells()[4]!.element.dispatchEvent(
        new InputEvent('beforeinput', {
          data,
          bubbles: true,
          cancelable: true,
        }),
      );
    expect(type('-')).toBe(false);
    expect(type('e')).toBe(true);
  });

  it('does not send an incomplete code', async () => {
    await mountForm({});
    await requestCode();
    await paste('ABCD2345');
    await paste('ABC');
    await fillPasswords();
    await submit();
    expect(password.restoreWithCode).not.toHaveBeenCalled();
    expect(component.text()).toContain('auth.reset_code_length');
  });

  it('lets the user try again after a wrong code', async () => {
    password.restoreWithCode.mockRejectedValueOnce({ status: 404 });
    await mountForm({});
    await requestCode();
    await submitCode();
    expect(component.text()).toContain('auth.reset_code_invalid_description');
    expect(document.activeElement).toBe(cells()[0]!.element);

    await submitCode();
    expect(component.text()).toContain('auth.password_reset_success_title');
  });

  it('waits out the cooldown, then resends for the same request', async () => {
    await mountForm({});
    await requestCode();
    expect(resendButton().attributes('disabled')).toBeDefined();

    await vi.advanceTimersByTimeAsync(76_000);
    expect(resendButton().attributes('disabled')).toBeUndefined();
    await resendButton().trigger('click');
    await settle();
    expect(password.beginRestore.mock.calls[1]!.slice(0, 2)).toEqual([
      EMAIL,
      'r1',
    ]);
    expect(resendButton().attributes('disabled')).toBeDefined();
  });

  it('starts a new request after 5 wrong codes', async () => {
    password.restoreWithCode.mockRejectedValue({ status: 404 });
    await mountForm({});
    await requestCode();
    for (let attempt = 0; attempt < 5; attempt++) await submitCode();
    expect(component.text()).toContain('auth.reset_code_blocked_description');
    const submitButton = () => component.find('button[type="submit"]');
    expect(submitButton().attributes('disabled')).toBeDefined();

    await vi.advanceTimersByTimeAsync(76_000);
    await resendButton().trigger('click');
    await settle();
    expect(password.beginRestore.mock.calls[1]!.slice(0, 2)).toEqual([
      EMAIL,
      undefined,
    ]);
  });

  // A new request would get a requestId but no email inside the cooldown.
  it('keeps the request when the user leaves and comes back', async () => {
    await mountForm({});
    await requestCode('User@example.com');
    await component.setProps({ mode: 'login' });
    await component.setProps({ mode: 'forgot-password' });
    expect(cells()).toHaveLength(0);

    await requestCode();
    expect(password.beginRestore).toHaveBeenCalledTimes(1);
    expect(cells()).toHaveLength(8);
  });

  it('stays on the email step when the request fails', async () => {
    password.beginRestore.mockRejectedValue({ status: 500 });
    await mountForm({});
    await requestCode();
    expect(component.text()).toContain('auth.password_reset_error_title');
    expect(cells()).toHaveLength(0);
  });

  it('shows why a link failed instead of leaving the page', async () => {
    password.restore.mockRejectedValue({ status: 404 });
    await mountForm({ mode: 'reset-password', token: 'old' });
    await fillPasswords();
    await submit();
    expect(password.restore.mock.calls[0]!.slice(0, 2)).toEqual([
      'old',
      PASSWORD,
    ]);
    expect(component.text()).toContain('auth.reset_password_error_description');
    expect(component.emitted('set-mode')).toBeUndefined();
  });
});
