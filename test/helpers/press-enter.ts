import type { VueWrapper } from '@vue/test-utils';

/**
 * Enter in a text field of the wrapper's form. A browser then clicks the form's
 * first submit button, hidden or not, and does nothing when that one is
 * disabled. happy-dom has no such behaviour, so this applies the rule itself.
 */
export function pressEnterInForm(wrapper: Pick<VueWrapper, 'find'>) {
  const form = wrapper.find('form').element as HTMLFormElement;
  const first = [...form.querySelectorAll('button')].find(
    (button) => button.type === 'submit',
  );
  if (first && !first.disabled) first.click();
}
