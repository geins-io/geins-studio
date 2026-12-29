import { describe, expect, it } from 'vitest';
import { mountWithContext } from '../../../test/helpers';
import { Feedback } from '#components';

const TITLE = '[data-slot="alert-title"]';
const TITLE_LIFT = '[&>svg+div]:translate-y-[-3px]';

describe('Feedback', () => {
  it('renders no title element without a title, and keeps the text level with the icon', async () => {
    const component = await mountWithContext(Feedback, {
      slots: { description: () => 'Only a description' },
    });

    expect(component.find(TITLE).exists()).toBe(false);
    expect(component.text()).toBe('Only a description');
    expect(component.classes()).not.toContain(TITLE_LIFT);
  });

  it('keeps the title element and its position with a title', async () => {
    const component = await mountWithContext(Feedback, {
      slots: { title: () => 'Title', description: () => 'Description' },
    });

    expect(component.find(TITLE).text()).toBe('Title');
    expect(component.classes()).toContain(TITLE_LIFT);
  });
});
