# `Feedback`

`Feedback` is the inline alert component — a thin wrapper around shadcn-vue's `Alert` that maps four semantic types (`positive`, `negative`, `warning`, `info`) to the matching variant and Lucide icon. Used for in-page status messaging that's stronger than helper text but doesn't need a toast.

## Features

- Four `type` values mapped to `Alert` variants and icons:
  - `positive` → `positive` variant + `CheckCircle2`
  - `negative` → `destructive` variant + `TriangleAlert`
  - `warning` → `warning` variant + `CircleAlert`
  - `info` (default) → `info` variant + `Info`
- Filled in the type's color: background, border, text and icon come from the `--{type}-callout-*` tokens (see [Colors](/guides/ui/colors#callouts)). Content inherits the callout's text color — don't set `text-muted-foreground` inside; use `opacity-80` for secondary lines
- Three slots: `description`, optional `title` and `actions`
- Without a `title` no title element is rendered: the description keeps its regular weight and its first line sits level with the icon

## Usage

### Basic Usage

```vue
<template>
  <Feedback type="warning">
    <template #title>{{ $t('orders.send_blocked_title') }}</template>
    <template #description>
      {{ $t('orders.send_blocked_description') }}
    </template>
  </Feedback>
</template>
```

### One line of text

Leave the title out when the message is a single line or sentence, and pass it as the `description`. A lone line in `title` turns bold and doesn't line up with the icon. Use a title when there's a headline **and** something to explain under it.

```vue
<template>
  <Feedback type="info">
    <template #description>
      {{ $t('sales_organisations.rep_reach_unsaved') }}
    </template>
  </Feedback>
</template>
```

### With actions

```vue
<template>
  <Feedback type="negative">
    <template #title>{{ $t('feedback_error_title') }}</template>
    <template #description>{{ $t('feedback_error_description') }}</template>
    <template #actions>
      <Button variant="secondary" @click="retry">{{ $t('retry') }}</Button>
    </template>
  </Feedback>
</template>
```

## Props

### `type`

```ts
type?: 'positive' | 'negative' | 'warning' | 'info'
```

Drives the variant and icon.

- **Default:** `'info'`

## Slots

### `title`

Optional alert headline, in bold above the description. Rendered only when the slot is provided.

### `description`

The alert body, or the whole message when there is no title — supports markup (used by [`QuotationDialogStatusTransition`](/components/quotation/QuotationDialogStatusTransition) to render a bulleted block-reasons list).

### `actions`

Optional trailing action row, rendered only when the slot is provided.

## Dependencies

- shadcn-vue `Alert`, `AlertTitle`, `AlertDescription`
