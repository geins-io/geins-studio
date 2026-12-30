# `useUserRouteStorage`

The `useUserRouteStorage` composable returns a ref saved in the browser's `localStorage`, scoped to the signed-in user and the current route path. Use it for per-list UI preferences, so column options and pinned filters share one naming and lifetime.

## Usage

```ts
const columnOrder = useUserRouteStorage<ColumnOrderState>('geins-order', {
  default: () => [],
});
```

The key is `${prefix}-${userId}${path}`, e.g. `geins-order-u1/assets`. Without a signed-in user, `userId` is `default`.

| Prefix                 | Owner                                                                   |
| ---------------------- | ----------------------------------------------------------------------- |
| `geins-cols`           | `TableView` column visibility (`geins-cols-v{n}` with `columnsVersion`) |
| `geins-order`          | `TableView` column order (`geins-order-v{n}` with `columnsVersion`)     |
| `geins-filters-pinned` | [`useListFilters`](/composables/useListFilters) pinned filters          |

## Behavior

- Values are stored as JSON. A default is saved on first use; without one, nothing is saved until the value is set.
- Blocked or full storage, and a saved value that can't be read, never throw: the default is used and changes last as long as the page.
- Not cookies, because nothing on the server reads these settings, and cookies would ride along on every request.

## Migration from cookies

These settings used to be cookies with the same names. Each call moves the ones still there, for every list, into `localStorage` and deletes them. A value stored already wins. An unreadable cookie is dropped; if saving fails, the cookie is kept for the next visit. This is temporary: see `migrateLegacyCookies` in the source.

## Type Definitions

```ts
function useUserRouteStorage<T>(
  prefix: string,
  options?: { default?: () => T },
): RemovableRef<T>;
```
