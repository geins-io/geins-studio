# `ContentChangelog`

`ContentChangelog` renders an entity's activity log as a [`TableView`](/components/table/TableView) — date, user, action, and a custom changes column that visualizes status transitions and date diffs as inline badges with arrows. Edit pages put it in their Changelog tab, inside a `ContentEditCard`. Used by quotations, sales organisations, sales reps (a card on the rep page) and districts.

## Features

- Leaves out the areas (`subEntity`) in `excludeAreas` — quotations pass `['message']`, which live in [`QuotationCommunications`](/components/quotation/QuotationCommunications)
- Reads both `changes` shapes with `parseChangelogChanges` (`app/utils/changelog.ts`): the order and quotation services' list (`[{ p, c: [from, to] }]`) and the wholesale services' map (`{ active: { from, to } }`, `{ districts: { added, removed } }`)
- Custom changes-column renderer:
  - `status` transitions render as `<StatusBadge from> → <StatusBadge to>`
  - `validTo` date changes render as `formatted from → formatted to`
  - Status + validTo on the same entry render side by side
  - Other property changes render as `property: from → to` separated by `·`; a value set on create as `property: value`, a cleared one as `property: from → -`, a list change as `property: +1, −2`
- Built-in retry support (emits `retry` for the consumer)
- Defers TableView mount until columns are derived — prevents the empty-columns hang in TanStack Table

## Usage

Fetch with `changelogApi.getForEntity(entity, id)` when the tab opens, not on page load:

```vue
<script setup lang="ts">
const { changelogApi } = useGeinsRepository();
const entries = ref<ChangelogEntry[]>([]);
const loading = ref(false);
const error = ref(false);

const fetchChangelog = async () => {
  loading.value = true;
  error.value = false;
  try {
    entries.value = await changelogApi.getForEntity('quotation', id);
  } catch {
    error.value = true;
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <ContentChangelog
    :entries="entries"
    :loading="loading"
    :error="error"
    :exclude-areas="['message']"
    @retry="fetchChangelog"
  />
</template>
```

## Props

### `entries`

```ts
entries: ChangelogEntry[]
```

Raw changelog entries from the API.

### `excludeAreas`

```ts
excludeAreas?: string[]
```

Areas (`subEntity`) to leave out, e.g. ones another tab shows.

- **Default:** `[]`

### `loading`

```ts
loading?: boolean
```

Pass the raw flag. A reload keeps the rows and dims them (see [`TableView`](/components/table/TableView#loading)).

- **Default:** `false`

### `error`

```ts
error?: boolean
```

Switches the table to its error empty-state with the Retry button (gated on the `retry` listener).

- **Default:** `false`

## Events

### `retry`

Emitted from the table's error empty-state Retry button.

## Type Definitions

```ts
interface ChangelogEntry {
  id: string | number;
  changeDate: string;
  identity?: string;
  action?: string;
  subEntity?: string;
  changes?: string; // JSON: ChangelogChange[] or ChangelogChangeMap
}

// Order and quotation services
interface ChangelogChange {
  p: string;
  c: string[];
}

// Wholesale services
type ChangelogChangeMap = Record<
  string,
  | { from?: ChangelogScalar; to?: ChangelogScalar } // ChangelogFieldChange
  | { added?: ChangelogScalar[]; removed?: ChangelogScalar[] } // ChangelogListChange
>;
```

## Dependencies

- [`TableView`](/components/table/TableView) (in `Simple` mode), [`StatusBadge`](/components/StatusBadge)
- [`useColumns`](/composables/useColumns), [`useDate`](/composables/useDate)
