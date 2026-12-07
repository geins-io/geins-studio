// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { BULK_CHUNK_SIZE, chunkIds, runInChunks, runPerItem } from '../bulk';

const ids = (n: number, prefix = 'a') =>
  Array.from({ length: n }, (_, i) => `${prefix}${i}`);

describe('chunkIds', () => {
  it('splits into chunks of at most 100', () => {
    const chunks = chunkIds(ids(250));
    expect(chunks.map((c) => c.length)).toEqual([100, 100, 50]);
    expect(BULK_CHUNK_SIZE).toBe(100);
  });

  it('returns one chunk at exactly the limit', () => {
    expect(chunkIds(ids(100))).toHaveLength(1);
  });

  it('returns no chunks for no ids', () => {
    expect(chunkIds([])).toEqual([]);
  });

  it('drops duplicates before chunking', () => {
    expect(chunkIds(['a', 'b', 'a', 'c', 'b'], 2)).toEqual([['a', 'b'], ['c']]);
  });
});

describe('runInChunks', () => {
  it('runs the chunks one after another, in order', async () => {
    const order: string[] = [];
    let running = 0;
    const call = vi.fn(async (chunk: string[]) => {
      running += 1;
      expect(running).toBe(1);
      await Promise.resolve();
      order.push(chunk[0]!);
      running -= 1;
    });
    const result = await runInChunks(ids(5), call, 2);
    expect(call).toHaveBeenCalledTimes(3);
    expect(order).toEqual(['a0', 'a2', 'a4']);
    expect(result).toEqual({
      succeeded: ids(5),
      failed: [],
      skipped: [],
      errors: [],
      responses: [undefined, undefined, undefined],
    });
  });

  it("collects each successful chunk's response", async () => {
    const call = vi.fn(async (chunk: string[]) => ({ first: chunk[0] }));
    const result = await runInChunks(ids(3), call, 2);
    expect(result.responses).toEqual([{ first: 'a0' }, { first: 'a2' }]);
  });

  it('fails a whole chunk when its call rejects and keeps going', async () => {
    const error = new Error('Assets not found.');
    const call = vi.fn(async (_chunk: string[], index: number) => {
      if (index === 1) throw error;
    });
    const result = await runInChunks(ids(5), call, 2);
    expect(call).toHaveBeenCalledTimes(3);
    expect(result.succeeded).toEqual(['a0', 'a1', 'a4']);
    expect(result.failed).toEqual(['a2', 'a3']);
    expect(result.errors).toEqual([error]);
  });

  it('makes no calls for no ids', async () => {
    const call = vi.fn();
    await expect(runInChunks([], call)).resolves.toEqual({
      succeeded: [],
      failed: [],
      skipped: [],
      errors: [],
      responses: [],
    });
    expect(call).not.toHaveBeenCalled();
  });
});

describe('runPerItem', () => {
  it('calls once per id, never more than `concurrency` at a time', async () => {
    let running = 0;
    let peak = 0;
    const call = vi.fn(async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 1));
      running -= 1;
    });
    const result = await runPerItem(ids(7), call, { concurrency: 3 });
    expect(call).toHaveBeenCalledTimes(7);
    expect(peak).toBe(3);
    expect(result.succeeded).toEqual(ids(7));
  });

  it('drops duplicate ids', async () => {
    const call = vi.fn(async (_id: string) => undefined);
    await runPerItem(['a', 'b', 'a'], call, { concurrency: 2 });
    expect(call.mock.calls.map(([id]) => id)).toEqual(['a', 'b']);
  });

  it('splits ids into succeeded, skipped and failed, in the order given', async () => {
    const readOnly = { status: 422 };
    const broken = new Error('boom');
    const call = vi.fn(async (id: string) => {
      // Later ids finish first, so the order must come from the input.
      await new Promise((resolve) => setTimeout(resolve, 10 - Number(id[1])));
      if (id === 'a1' || id === 'a4') throw readOnly;
      if (id === 'a2') throw broken;
      return id;
    });
    const result = await runPerItem(ids(5), call, {
      concurrency: 5,
      isSkipped: (error) => error === readOnly,
    });
    expect(result).toEqual({
      succeeded: ['a0', 'a3'],
      skipped: ['a1', 'a4'],
      failed: ['a2'],
      errors: [broken],
      responses: ['a0', 'a3'],
    });
  });

  it('fails every refusal without `isSkipped`', async () => {
    const call = vi.fn(async () => {
      throw { status: 422 };
    });
    const result = await runPerItem(ids(2), call);
    expect(result.failed).toEqual(ids(2));
    expect(result.skipped).toEqual([]);
  });

  it('makes no calls for no ids', async () => {
    const call = vi.fn();
    const result = await runPerItem([], call, { concurrency: 4 });
    expect(call).not.toHaveBeenCalled();
    expect(result.succeeded).toEqual([]);
  });
});
