# `useSubPage`

Opens a sub-page inside an entity page's tab and keeps it in the URL, next to `?tab=`: `/customers/sales-organisations/5?tab=1&rep=<id>`. Draw each one with [`ContentEditSubPage`](/components/content/edit/ContentEditSubPage).

## Features

- **The URL alone decides what is open.** There is no open state beside it, so browser Back and Forward, a reload and a pasted link all work.
- **Opening pushes a history entry**, so Back returns to the list. Tab changes still replace ([`ContentEditTabs`](/components/content/edit/ContentEditTabs)).
- **Closing steps back** when the list is the entry before, so the next Back doesn't stop on the list twice. Otherwise (a pasted link) it removes the parameter in place.
- **The parameter stays only while it opens something.** An unknown id, a removed entry or another tab drops it, without a new history entry. Until `loaded`, an id that isn't found yet is left alone. Nothing is rewritten once the user is on the way to another page.
- **A draft uses its `key`** as a temporary id. Once Save gives it a real one, that takes over in the URL. After a reload the key is unknown, so the page lands on the list.
- **Unsaved edits are safe.** A query change on the same path doesn't open the unsaved-changes dialog ([`useUnsavedChanges`](/composables/useUnsavedChanges)), and `openedEntries` keeps every opened sub-page mounted.

## Usage

```ts
const {
  activeKey: activeSalesRepKey,
  openedEntries: openedSalesReps,
  open: openSalesRep,
  close: closeSalesRep,
} = useSubPage({
  param: 'rep',
  tab: 1,
  entries: salesReps.visibleEntries,
  loaded: salesReps.loaded,
});
```

To run something when a sub-page opens or is left, watch `activeKey`. It covers the back link, browser Back and a tab change alike:

```ts
watch(activeSalesRepKey, (key, leftKey) => {
  if (key) studioUsers.load();
  if (leftKey) dropEmptyDraft(leftKey);
});
```

::: warning
Don't set `currentTab` before calling `open` from another tab. `open` switches the tab through the URL; a tab change of its own starts a second navigation, and the later one cancels the first.
:::

## Parameters

### `param`

```ts
param: string;
```

The query parameter that holds the open entry's id: `rep`, `price-list`. Use a name that no other part of the page uses.

### `tab`

```ts
tab: number;
```

Index of the tab the sub-page belongs to, as in `?tab=`.

### `entries`

```ts
entries: MaybeRefOrGetter<T[]>; // T extends SubPageEntry
```

The entries that can be opened. Leave out the ones marked for deletion: an entry that drops out closes its sub-page.

### `loaded`

```ts
loaded: MaybeRefOrGetter<boolean>;
```

Whether the entries have been read. It starts `false` and turns true once they're in, which is when an unknown id is dropped. Leave it `false` when the read failed, so a retry can still open the entry in the URL.

## Returns

### `activeKey`

```ts
activeKey: ComputedRef<string | undefined>;
```

The open entry's `key`, or `undefined` while the list shows.

### `openedEntries`

```ts
openedEntries: ComputedRef<T[]>;
```

Every entry opened since the page loaded that still exists. Render one `ContentEditSubPage` for each.

### `open`

```ts
open: (key: string) => Promise<void>;
```

Opens an entry by its `key`, from any tab. Resolves once the URL has changed; await `nextTick()` before reaching into the sub-page. Does nothing when it's already open.

### `close`

```ts
close: () => Promise<void>;
```

Returns to the list.

## Type definitions

```ts
interface SubPageEntry {
  key: string;
  saved?: Pick<EntityBase, '_id'>;
}

interface UseSubPageOptions<T extends SubPageEntry> {
  param: string;
  tab: number;
  entries: MaybeRefOrGetter<T[]>;
  loaded: MaybeRefOrGetter<boolean>;
}

interface UseSubPageReturnType<T extends SubPageEntry> {
  activeKey: ComputedRef<string | undefined>;
  openedEntries: ComputedRef<T[]>;
  open: (key: string) => Promise<void>;
  close: () => Promise<void>;
}
```
