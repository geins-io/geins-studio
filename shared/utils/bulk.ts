import type { BulkRunResult } from '#shared/types';

/** The most ids any bulk route accepts in one call. */
export const BULK_CHUNK_SIZE = 100;

/**
 * Split ids into chunks of at most `size`, dropping duplicates first — the bulk
 * routes refuse a body that lists an id twice.
 */
export function chunkIds(ids: string[], size = BULK_CHUNK_SIZE): string[][] {
  const unique = [...new Set(ids)];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += size) {
    chunks.push(unique.slice(i, i + size));
  }
  return chunks;
}

/**
 * Run `call` once per chunk, one after another. Each call is all-or-nothing on
 * the backend, so a rejected call fails every id in its chunk and the run moves
 * on to the next one.
 */
export async function runInChunks(
  ids: string[],
  call: (chunk: string[], index: number) => Promise<unknown>,
  size = BULK_CHUNK_SIZE,
): Promise<BulkRunResult> {
  const result: BulkRunResult = {
    succeeded: [],
    failed: [],
    skipped: [],
    errors: [],
    responses: [],
  };
  const chunks = chunkIds(ids, size);
  for (const [index, chunk] of chunks.entries()) {
    try {
      result.responses.push(await call(chunk, index));
      result.succeeded.push(...chunk);
    } catch (error) {
      result.failed.push(...chunk);
      result.errors.push(error);
    }
  }
  return result;
}

export interface RunPerItemOptions {
  /** Calls in flight at once. Default 1. */
  concurrency?: number;
  /** An expected refusal: the id lands in `skipped`, not `failed`. */
  isSkipped?: (error: unknown) => boolean;
}

/**
 * Run `call` once per id (duplicates dropped), at most `concurrency` at a
 * time, for actions whose API has no bulk route. The result lists ids in the
 * order given, whatever order the calls finish in.
 */
export async function runPerItem(
  ids: string[],
  call: (id: string) => Promise<unknown>,
  { concurrency = 1, isSkipped }: RunPerItemOptions = {},
): Promise<BulkRunResult> {
  const unique = [...new Set(ids)];
  const outcomes: Array<
    | { kind: 'succeeded'; response: unknown }
    | { kind: 'skipped' | 'failed'; error: unknown }
  > = [];
  let next = 0;
  const worker = async () => {
    while (next < unique.length) {
      const index = next++;
      try {
        outcomes[index] = {
          kind: 'succeeded',
          response: await call(unique[index]!),
        };
      } catch (error) {
        outcomes[index] = {
          kind: isSkipped?.(error) ? 'skipped' : 'failed',
          error,
        };
      }
    }
  };
  const workers = Math.max(1, Math.min(concurrency, unique.length));
  await Promise.all(Array.from({ length: workers }, worker));

  const result: BulkRunResult = {
    succeeded: [],
    failed: [],
    skipped: [],
    errors: [],
    responses: [],
  };
  unique.forEach((id, index) => {
    const outcome = outcomes[index]!;
    if (outcome.kind === 'succeeded') {
      result.succeeded.push(id);
      result.responses.push(outcome.response);
    } else {
      result[outcome.kind].push(id);
      if (outcome.kind === 'failed') result.errors.push(outcome.error);
    }
  });
  return result;
}
