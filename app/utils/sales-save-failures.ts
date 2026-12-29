import type {
  SalesOrganizationGrantSaveFailure,
  SalesRepSaveFailure,
} from '#shared/types';

/** The most failures the toast lists; the rest are counted. */
const MAX_LINES = 3;

export interface SalesSaveFailureText {
  title: string;
  lines: string[];
  /** The reps to show, by key. One whose removal failed is still hidden. */
  repKeys: string[];
}

const failureReason = (error: unknown, t: (key: string) => string): string =>
  composeErrorMessage(getApiErrorTitle(error), getApiErrorDetail(error)) ??
  t('error_try_again');

/**
 * What the sales organisation page says after a save that stored the
 * organisation but not everything on it: what wasn't saved, and why.
 */
export function salesSaveFailureText(
  {
    grants,
    reps,
  }: {
    grants: SalesOrganizationGrantSaveFailure[];
    reps: SalesRepSaveFailure[];
  },
  repName: (key: string) => string,
  t: (key: string, named?: object | number, plural?: number) => string,
): SalesSaveFailureText {
  const lines = [
    ...grants.map(
      ({ part, error }) => `${t(part, 2)}: ${failureReason(error, t)}`,
    ),
    ...reps.map(({ key, part, error }) => {
      const name = repName(key);
      const reason = failureReason(error, t);
      if (part === 'rep') return `${name}: ${reason}`;
      return part === 'removal'
        ? t('sales_organisations.save_removing_failed', { name, reason })
        : t('sales_organisations.save_rep_list_failed', {
            list: t(part, 2),
            name,
            reason,
          });
    }),
  ];
  const more = lines.length - MAX_LINES;
  // A rep that is stored without one of its lists isn't an unsaved rep.
  const onlyReps =
    !grants.length &&
    reps.every(({ part }) => part === 'rep' || part === 'removal');
  return {
    title: onlyReps
      ? t(
          'sales_organisations.save_reps_failed',
          { count: reps.length },
          reps.length,
        )
      : t('sales_organisations.save_partly_failed'),
    lines: [
      ...lines.slice(0, MAX_LINES),
      ...(more > 0 ? [t('more_count', { count: more })] : []),
      ...(grants.length ? [] : [t('sales_organisations.save_rest_saved')]),
    ],
    repKeys: [
      ...new Set(
        reps.filter(({ part }) => part !== 'removal').map(({ key }) => key),
      ),
    ],
  };
}
