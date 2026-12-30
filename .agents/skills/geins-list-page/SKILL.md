---
name: geins-list-page
description: "Guides correct implementation of entity list pages (index.vue) in the Geins Studio codebase. Use this skill whenever building a new list page, adding columns to an existing list, working with Tooltip columns, or debugging list page data flow. Trigger on: list page, list.vue, entity list, EntityList type, mapToListData, createTooltip, Tooltip column, useAsyncData list, TableView list, fetchError, list page pattern."
---

# Geins Studio — Entity List Page

List pages render a paginated, sortable table of entities at `pages/{domain}/{entity}/index.vue`. They follow a strict two-type pattern: the **API response type** and the **table display type**.

## Reference implementations

- **With Tooltip columns**: `app/pages/customers/companies/index.vue` (best reference for new list pages)
- **With data mapping**: `app/pages/orders/quotations/index.vue`
- **Simple (no mapping)**: `app/pages/pricing/price-lists/index.vue`

## The two-type pattern

Every list page defines two type aliases at the top:

```ts
type Entity = ChannelListItem;    // API response shape
type EntityList = ChannelList;     // Table display shape
```

The **Entity** type is what the API returns. The **EntityList** type is what the table renders — it may override array/object fields with `string`, `Tooltip`, or other display-friendly types.

### Defining the EntityList type

Follow the `CustomerCompanyList` pattern in `shared/types/Customer.ts`:

```ts
// In shared/types/Channel.ts
export interface ChannelList
  extends Omit<ChannelListItem, 'markets' | 'languages'> {
  markets: Tooltip;
  languages: Tooltip;
}
```

Use `Omit<Entity, ...fields>` to replace fields that need display transformation. Import `Tooltip` from `shared/types/Global.ts`.

## Page structure

```vue
<script setup lang="ts">
import type { Entity, EntityList, ColumnOptions } from '#shared/types';
import { ENTITIES, entityNewUrl, entityEditUrl } from '#shared/utils/entities';
import type { ColumnDef } from '@tanstack/vue-table';

type Entity = ApiResponseType;
type EntityList = TableDisplayType;

// placeholders: {entities} = the plural folder name; {entity} = the singular registry key
const scope = 'pages/{domain}/{entities}/index.vue';
const { t } = useI18n();

definePageMeta({ pageType: 'list' });

// 1. GLOBAL SETUP
const { domainApi } = useGeinsRepository();
const dataList = ref<EntityList[]>([]);
const entityName = ENTITIES.{entity}.key;
const newEntityUrl = entityNewUrl(entityName);
const loading = ref(true);
const columns = ref<ColumnDef<EntityList>[]>([]);

usePageError({ entityName, entityList: true, scope });
const fetchError = ref(false);

// 2. MAP DATA (transform API → display)
const mapToListData = (list: Entity[]): EntityList[] => {
  return list.map((item) => {
    const { arrayField: rawArray, ...rest } = item;
    return {
      ...rest,
      arrayField: createTooltip({
        items: rawArray,
        entityName: 'sub_entity',
        formatter: (x) => x.name,
        t,
      }),
    };
  });
};

// 3. FETCH DATA
const { data, error, refresh } = await useAsyncData<Entity[]>(
  '{domain}-{entity}-list',
  () => domainApi.entity.list(),
);

// 4. COLUMNS
const { getColumns, addActionsColumn } = useColumns<EntityList>();

onMounted(() => {
  watch([data, error], ([newData, newError]) => {
    if (newError) { fetchError.value = true; dataList.value = []; return; }
    fetchError.value = false;
    if (newData) { dataList.value = mapToListData(newData); }
  }, { immediate: true });

  const columnOptions: ColumnOptions<EntityList> = {
    columnTypes: { name: 'link', arrayField: 'tooltip', active: 'status' },
    // entityKey builds row links via the registry: entityEditUrl(key, row[idField]).
    // Use a raw `url` template only for external / filtered-list links.
    linkColumns: { name: { entityKey: entityName, idField: '_id' } },
    columnTitles: { active: t('status') },
    excludeColumns: ['fieldsToHide'],
    // Visible by default. Fields the API adds later start hidden (still in Column options).
    defaultColumns: ['name', 'arrayField', 'active'],
  };

  columns.value = getColumns(dataList.value, columnOptions);
  addActionsColumn(columns.value,
    { onEdit: (item: EntityList) => navigateTo(entityEditUrl(entityName, String(item._id))) },
    'actions', ['edit'],  // available actions
  );
  loading.value = false;
});
</script>
```

## Template

```vue
<template>
  <ContentHeader :title="$t('navigation.{entities}')">
    <ContentActionBar>
      <ButtonIcon icon="new" :href="newEntityUrl">
        {{ $t('new_entity', { entityName }) }}
      </ButtonIcon>
    </ContentActionBar>
  </ContentHeader>
  <NuxtErrorBoundary>
    <TableView
      :loading="loading"
      :entity-name="entityName"
      :columns="columns"
      :data="dataList"
      :error="fetchError"
      :on-retry="refresh"
    >
      <template #empty-actions>
        <ButtonIcon icon="new" variant="secondary" @click="navigateTo(newEntityUrl)">
          {{ $t('create_new_entity', { entityName }) }}
        </ButtonIcon>
      </template>
    </TableView>
  </NuxtErrorBoundary>
</template>
```

## Empty & error states

`TableView` renders empty + error states internally (`:error` / `:on-retry`) — table list pages get them for free. **Card-grid / non-table list pages** must supply them with the `<Empty>` primitive — NEVER hand-roll `Card`+`div` with manual centering. Wrap each in `<Card><CardContent class="p-0">` (the primitive provides its own padding, so `p-0` avoids double-pad):

```vue
<!-- Error -->
<Card v-else-if="error">
  <CardContent class="p-0">
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="destructive"><LucideXCircle /></EmptyMedia>
        <EmptyTitle>{{ $t('feedback_error') }}</EmptyTitle>
        <EmptyDescription>{{ $t('error_empty_description') }}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <ButtonIcon icon="retry" variant="secondary" @click="refresh()">
          {{ $t('retry') }}
        </ButtonIcon>
      </EmptyContent>
    </Empty>
  </CardContent>
</Card>

<!-- Empty -->
<Card v-else-if="items.length === 0">
  <CardContent class="p-0">
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><LucidePackage class="size-5" /></EmptyMedia>
        <EmptyTitle>{{ $t('...no_items') }}</EmptyTitle>
        <EmptyDescription>{{ $t('...no_items_description') }}</EmptyDescription>
      </EmptyHeader>
      <!-- optional action; use Button/ButtonIcon as-child for links -->
    </Empty>
  </CardContent>
</Card>
```

Ref: [orchestrator/index.vue](app/pages/orchestrator/index.vue), [settings/orchestrator/kits/index.vue](app/pages/settings/orchestrator/kits/index.vue).

## Tooltip columns with `createTooltip()`

Use `createTooltip()` from `app/utils/tooltip.ts` to transform arrays into display-friendly tooltips:

```ts
import { createTooltip } from '@/utils/tooltip';  // auto-imported

const markets = createTooltip({
  items: channel.markets,        // the array to summarize
  entityKey: 'market',           // i18n key for "N markets" / "No markets"
  formatter: (m) => m.country.name,  // how to render each item in tooltip
  t,                             // translation function
});
// Result: { displayValue: "2 markets", contentValue: ["Sweden", "Norway"], disabled: false }
```

The `Tooltip` type (`shared/types/Global.ts`):
```ts
interface Tooltip {
  displayValue: string;   // shown in the cell
  contentValue: string[]; // shown on hover: the first 10, then "+n more"
  disabled?: boolean;     // true when empty (no hover)
}
```

When the API gives the count and the names come from another read, pass `count` too: if the names failed to load (`items: undefined`) or don't add up to it, the cell shows the API's count without a hover rather than a wrong number or "No …". Load such names in the same `useAsyncData` as the rows, once per page (group them in the browser, never one call per row), and give the column a `sortingFn` on the numeric count — a `Tooltip` object doesn't sort. Ref: `app/pages/customers/sales-organisations/index.vue`.

Set `columnTypes: { fieldName: 'tooltip' }` in column options to render `TableCellTooltip`.

## Column types reference

| Type | Cell component | Use for |
|------|---------------|---------|
| `'link'` | `NuxtLink` | Name/title columns that navigate to detail page |
| `'tooltip'` | `TableCellTooltip` | Arrays summarized as count + hover list |
| `'status'` | `TableCellStatus` → `StatusBadge` | Status strings or boolean active/inactive |
| `'currency'` | `TableCellCurrency` | Price/amount fields |
| `'channels'` | `TableCellChannels` | Channel name display |
| `'tags'` | `TableCellTags` | Tag arrays |
| `'boolean'` | `TableCellBoolean` | True/false display |

## Actions column

```ts
addActionsColumn(columns, props, type, availableActions);
```

- `type`: `'actions'` (dropdown menu), `'delete'` (single button), `'edit'` (single button)
- `availableActions`: subset of `['edit', 'copy', 'delete', 'remove']`
- For edit-only: `addActionsColumn(columns, { onEdit: ... }, 'actions', ['edit'])`
- For full CRUD: pass `onEdit`, `onCopy`, `onDelete` handlers
- `disabledActions`: static array or `(item) => string[]` callback for per-row logic

## Error handling pattern

Always use the `fetchError` ref — never let API errors crash the page:

```ts
const fetchError = ref(false);
// Inside onMounted watch:
if (newError) { fetchError.value = true; dataList.value = []; return; }
fetchError.value = false;
```

Pass `:error="fetchError"` and `:on-retry="refresh"` to `TableView`. This shows an inline error state with a retry button instead of a fatal error page.

Wrap `TableView` in `<NuxtErrorBoundary>` as a runtime safety net for unexpected rendering errors.

## Changing an existing list's default columns

`TableView` saves column visibility and order in per-user `localStorage` keys on the **first visit**, so editing `defaultColumns` (or the default order) on a list people have opened only reaches new users. Bump the list's `:columns-version` in the same change — everyone's saved column options on that list reset once to the new defaults. Ref: `app/pages/orders/quotations/index.vue`.

## Checklist for new list pages

- [ ] Define `EntityList` type in `shared/types/` with Tooltip overrides for array fields
- [ ] Export from `shared/types/index.ts`
- [ ] `definePageMeta({ pageType: 'list' })`
- [ ] `mapToListData` with `createTooltip()` for array → Tooltip transformation
- [ ] `columnTypes` set for link, tooltip, status columns
- [ ] `excludeColumns` for fields never shown in the table
- [ ] `defaultColumns` for the columns visible by default — anything else (incl. fields the API adds later) starts hidden but toggleable
- [ ] Actions column with appropriate `availableActions`
- [ ] `NuxtErrorBoundary` + `fetchError` pattern
- [ ] `pnpm typecheck && pnpm lint:check && pnpm test:changed` pass
- [ ] At least one Vitest render test
