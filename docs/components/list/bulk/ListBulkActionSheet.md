# `ListBulkActionSheet`

`ListBulkActionSheet` runs one action over a list's selection. A narrow action list sits on the left, the picked action's properties on the right, and Run opens [`ListBulkActionConfirm`](/components/list/bulk/ListBulkActionConfirm).

## Features

- **Actions are config** (`BulkAction` from `#shared/types`), so each domain plugs in its own. An action with a `component` gets a properties pane bound with `v-model` to its value. `initialValue()` seeds that value each time the action is picked, so switching actions drops the old value. The pane is keyed by the action's `key`, so two actions sharing one component (e.g. add tags / add channels) each get a fresh instance.
- **Run is gated**: disabled until an action is picked, the selection isn't empty, and `isValid(value)` passes (no `isValid` = always valid).
- `SheetContent width="medium"`: a fixed `w-60` action list and a `flex-1` properties pane from `sm` up, stacked below.
- Not a `PanelEdit`: there is nothing to keep, so closing just drops the draft. Each open starts with no action picked.
- After a run the sheet closes and re-emits `done` from the confirm step.

## Usage

```vue
<script setup lang="ts">
import type { BulkAction, BulkRunResult } from '#shared/types';

const actions = computed<BulkAction[]>(() => [
  {
    key: 'move-to-trash',
    label: t('asset_library.move_to_trash'),
    icon: 'Trash2',
    description: (count) =>
      t('asset_library.bulk_trash_description', { count }, count),
    run: (ids, _value, options) => assetApi.bulkDelete(ids, options),
    successMessage: (count) =>
      t('asset_library.bulk_moved_to_trash', { count }, count),
  },
]);

async function onDone(result: BulkRunResult) {
  selectedIds.value = result.failed;
  await refresh();
}
</script>

<template>
  <ListBulkActionSheet
    v-model:open="sheetOpen"
    :actions="actions"
    :ids="selectedIds"
    entity-key="asset"
    @done="onDone"
  />
</template>
```

## `BulkAction`

| Field                              | Type                      | Notes                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `key`                              | `string`                  | Unique per sheet.                                                                                                                                                                                                                                                                                                                               |
| `label`                            | `string`                  | Translated. Also the confirm button's text, so make it a verb phrase ("Add tags", "Move to trash").                                                                                                                                                                                                                                             |
| `icon`                             | `string`                  | Lucide name, resolved with `useLucideIcon`.                                                                                                                                                                                                                                                                                                     |
| `component`                        | `Component \| string`     | Properties pane, `v-model` to the value. Omit for no input.                                                                                                                                                                                                                                                                                     |
| `componentProps`                   | `Record<string, unknown>` | Bound onto `component`.                                                                                                                                                                                                                                                                                                                         |
| `initialValue()`                   | `TValue`                  | Fresh value on pick.                                                                                                                                                                                                                                                                                                                            |
| `isValid(value)`                   | `boolean`                 | Gates Run. Defaults to valid.                                                                                                                                                                                                                                                                                                                   |
| `confirmTitle(count, value)`       | `string`                  | The confirm step's question, e.g. "Add 2 tags to 63 assets?". Without it the confirm shows a generic title and "You're about to run…" line.                                                                                                                                                                                                     |
| `summary(value)`                   | `BulkConfirmSummary`      | The value on the confirm step: `{ tags }` (pills), `{ path, icon? }` (a trail such as a folder path) or `{ list }` (bullets). Omit when the title says it all.                                                                                                                                                                                  |
| `warning(value)`                   | `BulkConfirmWarning`      | `{ title, description }` shown as a warning callout on the confirm step, for a real consequence (e.g. URLs that change).                                                                                                                                                                                                                        |
| `description(count)`               | `string`                  | Properties-pane line for an action with no `component`, saying what Run does. Without it the pane says the action has no properties, which reads as unfinished.                                                                                                                                                                                 |
| `note(value)`                      | `string \| undefined`     | Muted confirm line, e.g. what's kept or whether the change can be undone.                                                                                                                                                                                                                                                                       |
| `destructive`                      | `boolean`                 | Destructive confirm button. Leave it off for recoverable actions (move to trash).                                                                                                                                                                                                                                                               |
| `run(ids, value, options)`         | `Promise<unknown>`        | One chunk (≤ 100 ids). Spread `options` into the fetch; let errors propagate.                                                                                                                                                                                                                                                                   |
| `describeError(error)`             | `string \| undefined`     | Friendly failure reason. When set, the action owns its failure toast (the global one is silenced).                                                                                                                                                                                                                                              |
| `perItem`                          | `BulkPerItem`             | No bulk route: `run` gets one id per call, `{ concurrency }` at once; `isSkipped(error)` counts an expected refusal as skipped, `skippedMessage(count)` words it in the summary toast; `failedTitle()` / `failedMessage(count)` replace the default failure title and "still selected" line. See [`useBulkRunner`](/composables/useBulkRunner). |
| `successMessage(count, responses)` | `string`                  | Success toast title. `responses` are the successful chunks' results.                                                                                                                                                                                                                                                                            |
| `startJob(count, responses, ids)`  | `boolean`                 | For work that lands after the calls: start a [background job](/composables/useBackgroundJobs) and return `true`, and its "started" toast replaces the success toast. `ids` are the ones whose chunk went through.                                                                                                                               |

## Props

| Prop        | Type           | Notes                                                        |
| ----------- | -------------- | ------------------------------------------------------------ |
| `actions`   | `BulkAction[]` | In list order.                                               |
| `ids`       | `string[]`     | The selection.                                               |
| `entityKey` | `string`       | Raw entity key (e.g. `'asset'`) for the count.               |
| `scopeNote` | `string`       | Optional extra confirm line about what the selection covers. |

## Models and events

| Name           | Type                      | Notes                        |
| -------------- | ------------------------- | ---------------------------- |
| `v-model:open` | `boolean`                 |                              |
| `done`         | `(BulkRunResult) => void` | After a run, success or not. |

## Dependencies

- [`ListBulkActionConfirm`](/components/list/bulk/ListBulkActionConfirm), [`useBulkRunner`](/composables/useBulkRunner)
- shadcn-vue `Sheet`, `Button`
