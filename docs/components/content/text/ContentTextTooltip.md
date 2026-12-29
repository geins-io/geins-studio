# `ContentTextTooltip`

Wraps inline text with a `TooltipProvider` so that hovering reveals additional detail. Used in `ContentDataList` for array values that show a count with a tooltip listing the items.

## Features

- 100ms hover delay for snappy feel
- `names` lists names, the first 10 and then a bold "+n more" (`tooltipNames`, `app/utils/tooltip.ts`), so a long list never fills the screen. There is no "show more" button: the tooltip closes when the mouse leaves it
- Tooltip content max-width `24rem` to wrap long lists cleanly
- `triggerClass` prop for custom trigger styling

## Usage

### Basic Usage

```vue
<template>
  <ContentTextTooltip>
    3 categories
    <template #tooltip>Accessories, Footwear, Outerwear</template>
  </ContentTextTooltip>
</template>
```

### List of names

```vue
<template>
  <ContentTextTooltip :names="companyNames">452 companies</ContentTextTooltip>
</template>
```

Pass a list as `names`, never a joined string in the slot.

## Props

### `names`

```ts
names?: string[]
```

- **Description:** Names to list instead of the `tooltip` slot.

### `total`

```ts
total?: number
```

- **Default:** `names.length`
- **Description:** The real number, when `names` holds only the first ones.

### `triggerClass`

```ts
triggerClass?: string
```

- **Type:** `string`
- **Default:** `''`
- **Description:** Additional CSS classes applied to the trigger `<span>`.

## Slots

### default

The visible trigger content (e.g. a count label like "3 categories").

### `tooltip`

The content shown inside the tooltip popover on hover. Replaces `names`.

## Dependencies

- shadcn-vue [`Tooltip`](/components/shadcn-vue)
