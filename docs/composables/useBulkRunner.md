# `useBulkRunner`

`useBulkRunner` runs a `BulkAction` over a selection in chunks and toasts the outcome. The bulk routes take at most 100 ids per call and are all or nothing per call. An action whose API has no bulk route runs one id per call instead (`perItem`).

## Features

- Drops duplicate ids and splits them into chunks of 100 (`chunkIds`, `#shared/utils/bulk`), then runs them **one after another** (`runInChunks`). A rejected call fails every id in its chunk, and the run moves on.
- **One chunk:** a failure is left to the global API error toast (`$geinsApi`), so it carries the backend's message and `errorContext`.
- **Several chunks:** each call gets `suppressErrorToast: true`, and the run ends with one toast: the action's `successMessage`, or "X of N … updated" with the first error's title and "The rest are still selected."
- **Actions with `describeError`** own their failure toast even for one chunk: every call gets `suppressErrorToast: true`, and a failure toasts "Bulk action failed" (or the partial summary) with the action's friendly reason. Use it when the backend's detail would list raw ids, as bulk move does.
- `successMessage(count, responses)` gets every successful chunk's response, so an action can tell outcomes apart (bulk move says "Already in this folder" when every chunk answered `204`).
- **Per-item actions** (`perItem: { concurrency, isSkipped?, skippedMessage?, failedTitle?, failedMessage? }`) get one id per `run` call, `concurrency` calls at once (`runPerItem`), every call silenced. A refusal `isSkipped` accepts (e.g. a `422` for a read-only item) lands in `skipped`, not `failed`. All done: the `successMessage` toast. Otherwise one summary: "X of N … updated" (or "Bulk action failed" when nothing went through), the `skippedMessage` line, and for failures the first error's title and how many are still selected — negative with failures, warning with only skips. `failedTitle` / `failedMessage` replace "Bulk action failed" and the "still selected" line for a caller that isn't a selection (e.g. a panel's Save). The companies list's **Set district** and the district panel's Save run this way.
- Errors are logged with `useGeinsLog`. Returns `{ succeeded, failed, skipped, errors, responses }` so the caller can keep the failed ids selected.

## Usage

```ts
const { run } = useBulkRunner();
const result = await run(action, selectedIds.value, value, 'asset');
selectedIds.value = result.failed;
```

## Returns

| Name  | Type                                                                                                              |
| ----- | ----------------------------------------------------------------------------------------------------------------- |
| `run` | `<TValue>(action: BulkAction<TValue>, ids: string[], value: TValue, entityKey: string) => Promise<BulkRunResult>` |

`entityKey` is the raw entity key for the partial-failure toast.

## Type

```ts
interface UseBulkRunnerReturnType {
  run: <TValue>(
    action: BulkAction<TValue>,
    ids: string[],
    value: TValue,
    entityKey: string,
  ) => Promise<BulkRunResult>;
}
```

## Dependencies

- `chunkIds`, `runInChunks`, `runPerItem` from `#shared/utils/bulk`
- `useToast`, `useGeinsLog`, `useI18n`
