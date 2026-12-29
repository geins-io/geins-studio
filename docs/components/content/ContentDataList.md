# `ContentDataList`

Renders a labeled separator followed by a key/value list, with support for plain text, copy-to-clipboard, tooltip, link and badge display types.

## Features

- Each `DataItem` can render as plain text, a copyable badge, a tooltip, a `NuxtLink`, or a `Badge`
- A `Badge` row takes its tone from `variant` (default `neutral`) and, with `tooltip`, explains itself on hover (focusable, so keyboards reach it too)
- An `Array` row shows how many values it has ("3 companies"), with `names` on hover: the first 10, then "+n more". When `value` and `names` hold only the first ones, `count` gives the real number
- A `Link` row to something else, another entity included, takes `target: '_blank'`. It then gets `rel="noopener noreferrer"` and a `LucideExternalLink` indicator. Leave `target` out only for another version of the same entity
- Uses `v-auto-animate` for smooth item additions/removals
- Optional section `label` passed to the `Separator` component

## Usage

### Basic Usage

```vue
<script setup lang="ts">
import type { DataItem } from '#shared/types';
import { DataItemDisplayType } from '#shared/types';

const items: DataItem[] = [
  {
    label: 'Order ID',
    value: 'ORD-123',
    displayType: DataItemDisplayType.Copy,
  },
  { label: 'Status', value: 'Pending' },
  {
    label: 'Customer',
    value: 'johndoe',
    displayType: DataItemDisplayType.Link,
    href: '/customers/johndoe',
    target: '_blank',
  },
];
</script>

<template>
  <ContentDataList :data-list="items" label="Order Details" />
</template>
```

### Array row

```ts
const items: DataItem[] = [
  {
    label: 'Reaches',
    value: firstNames, // 10 of 312
    count: 312, // leave out when `value` holds them all
    names: firstNames,
    displayType: DataItemDisplayType.Array,
    entityKey: 'company',
  },
];
```

### Badge row

```ts
const items: DataItem[] = [
  {
    label: 'Type',
    value: 'Internal',
    displayType: DataItemDisplayType.Badge,
    variant: 'info',
    tooltip: 'Your own sales team. Its reps are people in your organisation.',
  },
];
```

## Props

### `dataList`

```ts
dataList?: DataItem[]
```

- **Type:** `DataItem[]`
- **Default:** `[]`
- **Description:** Array of data rows to render. Each item describes its label, value, and display behavior.

### `label`

```ts
label?: string
```

- **Type:** `string`
- **Default:** `''`
- **Description:** Section label passed to the `Separator` above the list.

## Type Definitions

```ts
enum DataItemDisplayType {
  String = 'string',
  Copy = 'copy',
  Link = 'link',
  Array = 'array',
  Badge = 'badge',
}

// Badge tones; each is a `Badge` variant.
type DataItemBadgeVariant =
  | 'neutral'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'purple'
  | 'teal'
  | 'indigo'
  | 'pink'
  | 'slate';

interface DataItem {
  label: string;
  value: unknown;
  displayValue?: string;
  names?: string[]; // Array rows, shown on hover
  displayType?: DataItemDisplayType;
  href?: string;
  target?: '_blank' | '_self';
  entityKey?: string; // used with Array type for pluralization
  count?: number; // Array rows, when `value` holds only the first ones
  variant?: DataItemBadgeVariant; // Badge rows, default 'neutral'
  tooltip?: string; // Badge rows, shown on hover
}
```

## Dependencies

- [`ContentTextCopy`](/components/content/text/ContentTextCopy)
- [`ContentTextTooltip`](/components/content/text/ContentTextTooltip)
- shadcn-vue `Badge` and `Tooltip`
- shadcn-vue [`Separator`](/components/shadcn-vue)
