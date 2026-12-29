import type { BulkAction, BulkRunResult } from '#shared/types';
import { chunkIds, runInChunks, runPerItem } from '#shared/utils/bulk';
import { useToast } from '@/components/ui/toast/use-toast';

export interface UseBulkRunnerReturnType {
  /** Run `action` over `ids` in chunks of 100 (or per id), toast the outcome, return it. */
  run: <TValue>(
    action: BulkAction<TValue>,
    ids: string[],
    value: TValue,
    entityKey: string,
  ) => Promise<BulkRunResult>;
}

/**
 * Chunked runner for bulk actions. A single chunk leaves a failure to the global
 * API error toast; several chunks silence it per call and give one summary
 * toast ("X of N updated") instead, so a long run can't stack a toast per chunk.
 * An action with `describeError` always owns its failure toast. A `perItem`
 * action runs one id per call, always silenced, and the summary also counts
 * the ids it skipped.
 */
export function useBulkRunner(): UseBulkRunnerReturnType {
  const { t } = useI18n();
  const { toast } = useToast();
  const { geinsLogError } = useGeinsLog('composables/useBulkRunner');

  async function run<TValue>(
    action: BulkAction<TValue>,
    ids: string[],
    value: TValue,
    entityKey: string,
  ): Promise<BulkRunResult> {
    const { perItem } = action;
    const multi = !perItem && chunkIds(ids).length > 1;
    const ownsErrors = !!action.describeError;
    const options =
      perItem || multi || ownsErrors ? { suppressErrorToast: true } : {};
    const result = perItem
      ? await runPerItem(ids, (id) => action.run([id], value, options), {
          concurrency: perItem.concurrency,
          isSkipped: perItem.isSkipped,
        })
      : await runInChunks(ids, (chunk) => action.run(chunk, value, options));
    const total =
      result.succeeded.length + result.failed.length + result.skipped.length;

    for (const error of result.errors) {
      geinsLogError(action.key, getErrorMessage(error));
    }

    // Runs for a partial success too: the chunks that went through still land.
    const started =
      result.succeeded.length > 0 &&
      !!action.startJob?.(
        result.succeeded.length,
        result.responses,
        result.succeeded,
      );

    if (!result.failed.length && !result.skipped.length) {
      if (started) return result;
      toast({
        title: action.successMessage(total, result.responses),
        variant: 'positive',
      });
    } else if (perItem) {
      const firstError = result.errors[0];
      const reason = firstError
        ? (action.describeError?.(firstError) ?? getApiErrorTitle(firstError))
        : undefined;
      const description = [
        result.skipped.length
          ? perItem.skippedMessage?.(result.skipped.length)
          : undefined,
        result.failed.length
          ? composeErrorMessage(
              reason,
              perItem.failedMessage?.(result.failed.length) ??
                t(
                  'bulk_action_failed_selected',
                  { count: result.failed.length },
                  result.failed.length,
                ),
            )
          : undefined,
      ]
        .filter(Boolean)
        .join(' ');
      toast({
        title:
          result.succeeded.length || result.skipped.length
            ? t(
                'bulk_action_partial',
                { succeeded: result.succeeded.length, total, entityKey },
                total,
              )
            : (perItem.failedTitle?.() ?? t('bulk_action_failed')),
        description: description || undefined,
        variant: result.failed.length ? 'negative' : 'warning',
      });
    } else if (multi || ownsErrors) {
      // Never the detail: the bulk routes list the refused ids there.
      const firstError = result.errors[0];
      const reason =
        action.describeError?.(firstError) ?? getApiErrorTitle(firstError);
      toast({
        title: multi
          ? t(
              'bulk_action_partial',
              { succeeded: result.succeeded.length, total, entityKey },
              total,
            )
          : t('bulk_action_failed'),
        description: multi
          ? composeErrorMessage(reason, t('bulk_action_failed_kept'))
          : reason,
        variant: 'negative',
      });
    }
    return result;
  }

  return { run };
}
