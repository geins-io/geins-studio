# `FormInputPickList`

`FormInputPickList` is a list to tick several things in, such as people to add in a dialog. Each option has a title and, if it needs one, a muted second line.

## When to use it

- **`FormInputPickList`** — a short or medium list the user should see all of, with one or two lines per option.
- [`FormInputTagsSearch`](/components/form/input/FormInputTagsSearch.md) — the user knows what to search for, and only the picks need to show.
- [`TableView`](/components/table/TableView.md) with row selection — the user needs to compare columns, sort, or page through many rows.

Every option is rendered, so it isn't meant for thousands of them.

## Features

- A search over the title and the second line. Only the options scroll; the search and the "all" row stay put.
- An "all" row with the number of options it picks. During a search it reads **All that match your search** and picks or drops only those, so nothing out of sight changes. It shows a dash when only some are picked.
- Locked options (`locked`) are ticked and disabled. The "all" row leaves them out, and they are never added to the model. Use `note` to say why.
- Loading (skeleton rows), a failed load with Retry, an empty list and a search without a match are built in, with texts from `entityKey`.

The model isn't cleaned up when `options` change: if a picked option can disappear or become locked while the list is open, filter the picks before using them.

## Usage

```vue
<script setup lang="ts">
import type { PickListOption } from '#shared/types';

const picked = ref<string[]>([]);
const options: PickListOption[] = [
  { value: 'ada', label: 'Ada Lovelace', description: 'ada@example.com' },
  {
    value: 'bo',
    label: 'Bo Ek',
    description: 'bo@example.com',
    locked: true,
    note: 'Already added',
  },
];
</script>

<template>
  <FormInputPickList
    v-model="picked"
    :options="options"
    entity-key="user"
    :loading="loading"
    :error="error"
    @retry="load"
  />
</template>
```

## Props

| Prop            | Type                   | Default        | Notes                                                                                              |
| --------------- | ---------------------- | -------------- | -------------------------------------------------------------------------------------------------- |
| `modelValue`    | `string[]` (`v-model`) | `[]`           | The picked options' `value`s.                                                                      |
| `options`       | `PickListOption[]`     | —              | `{ value, label, description?, locked?, note? }`.                                                  |
| `entityKey`     | `string`               | —              | Raw i18n key of what the options are. Used for the search field, "all" row, empty and error texts. |
| `allLabel`      | `string`               | "All {entity}" | The "all" row without a search.                                                                    |
| `emptyText`     | `string`               | "No {entity}"  | Shown instead of the list when `options` is empty.                                                 |
| `allLockedText` | `string`               | —              | Shown instead of the list when every option is locked. Without it the locked options are listed.   |
| `loading`       | `boolean`              | `false`        |                                                                                                    |
| `error`         | `boolean`              | `false`        | Shows the error with Retry, whatever is in `options`.                                              |

## Events

- `update:modelValue` — `(values: string[])`.
- `retry` — Retry was clicked after a failed load.

## Used by

- [`SalesOrganizationRepDialogAdd`](/components/sales-organization/SalesOrganizationRepDialogAdd.md)
