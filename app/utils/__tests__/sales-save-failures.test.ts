import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import type { SalesRepSaveFailure } from '#shared/types';
import en from '../../../i18n/locales/en.json';
import { salesSaveFailureText } from '../sales-save-failures';

const error = (title: string) => ({ originalError: { data: { title } } });
const rep = (
  key: string,
  part: SalesRepSaveFailure['part'] = 'rep',
): SalesRepSaveFailure => ({ key, part, error: error(`No ${key}.`) });

// The titles and lines are the feature, so they need the real copy.
const { t } = createI18n({
  legacy: false,
  locale: 'en',
  messages: { en, sv: en },
}).global;
const text = (
  reps: SalesRepSaveFailure[],
  grants: Parameters<typeof salesSaveFailureText>[0]['grants'] = [],
) => salesSaveFailureText({ grants, reps }, (key) => key.toUpperCase(), t);

describe('salesSaveFailureText', () => {
  it('names the one rep that failed and says the rest was saved', () => {
    expect(text([rep('ada')])).toEqual({
      title: "1 sales rep wasn't saved",
      lines: ['ADA: No ada.', 'Everything else was saved.'],
      repKeys: ['ada'],
    });
  });

  it('lists three and counts the rest', () => {
    const result = text(['a', 'b', 'c', 'd', 'e'].map((key) => rep(key)));
    expect(result.title).toBe("5 sales reps weren't saved");
    expect(result.lines).toEqual([
      'A: No a.',
      'B: No b.',
      'C: No c.',
      '+2 more',
      'Everything else was saved.',
    ]);
    expect(result.repKeys).toHaveLength(5);
  });

  it("doesn't call a rep unsaved when only its companies failed", () => {
    expect(text([rep('ada', 'district'), rep('ada', 'company')])).toEqual({
      title: "Some changes weren't saved",
      lines: [
        'Districts for ADA: No ada.',
        'Companies for ADA: No ada.',
        'Everything else was saved.',
      ],
      repKeys: ['ada'],
    });
  });

  it('has no rep to show after a failed removal', () => {
    expect(text([rep('ada', 'removal')])).toEqual({
      title: "1 sales rep wasn't saved",
      lines: ['Removing ADA: No ada.', 'Everything else was saved.'],
      repKeys: [],
    });
  });

  it("leaves out “everything else” when the organisation's own lists failed", () => {
    const grants = [{ part: 'company' as const, error: new Error('down') }];
    expect(text([rep('ada')], grants)).toEqual({
      title: "Some changes weren't saved",
      lines: ['Companies: Please try again.', 'ADA: No ada.'],
      repKeys: ['ada'],
    });
  });
});
