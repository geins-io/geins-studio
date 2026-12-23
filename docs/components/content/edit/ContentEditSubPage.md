# `ContentEditSubPage`

`ContentEditSubPage` is a page inside an edit page's tab, opened from a list on that tab: a sales rep on a sales organisation, a price list on a company. It draws the back link and holds the content. [`useSubPage`](/composables/useSubPage) decides which one is open and keeps it in the URL.

## Features

- Back link at the top (`ButtonIcon`, arrow left), which emits `back`
- A closed sub-page stays mounted and is only hidden (`v-show`), so unsaved edits survive going back and forth
- While one is open, the floating summary toggle of [`ContentEditMain`](/components/content/edit/ContentEditMain) lines up with the first card under the back link. Nothing to pass: the toggle looks for `data-sub-page="open"` inside the layout

## Usage

One per opened entry, next to the list it replaces. Hide the list while a sub-page is open:

```vue
<script setup lang="ts">
const { activeKey, openedEntries, open, close } = useSubPage({
  param: 'rep',
  tab: 1,
  entries: salesReps.visibleEntries,
  loaded: salesReps.loaded,
});
</script>

<template>
  <ContentEditMainContent v-if="currentTab === 1">
    <ContentEditCard v-show="!activeKey" :title="$t('sales_rep', 2)">
      <!-- the table; a row calls open(key) -->
    </ContentEditCard>
    <ContentEditSubPage
      v-for="entry in openedEntries"
      :key="entry.key"
      :open="activeKey === entry.key"
      :back-label="$t('sales_organisations.back_to_sales_reps')"
      @back="close"
    >
      <SalesOrganizationRepEdit v-model:draft="entry.draft" />
    </ContentEditSubPage>
  </ContentEditMainContent>
</template>
```

Key it by the entry's `key`, never its `_id`: a draft keeps its key when Save creates it, so its form isn't remounted.

## Props

### `open`

```ts
open: boolean;
```

Whether this is the one on screen.

### `backLabel`

```ts
backLabel: string;
```

The back link's text, naming the list it returns to ("Back to sales reps").

## Emits

### `back`

The back link was clicked. Bind it to `close` from [`useSubPage`](/composables/useSubPage).

## Slots

### default

The sub-page's cards, stacked with the layout's gap.

## Used by

- `app/pages/customers/sales-organisations/[id].vue`: sales reps
- `app/pages/customers/companies/[id].vue`: company price lists
