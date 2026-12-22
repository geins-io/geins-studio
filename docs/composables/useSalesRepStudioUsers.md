# `useSalesRepStudioUsers`

The Studio users a sales rep's **Studio** login is picked from, on the sales organisation page's rep page ([`SalesOrganizationRepEdit`](/components/sales-organization/SalesOrganizationRepEdit.md)). A rep's Studio login is its `apiUsername`: a Studio user's `_id`.

## Features

- `load()` reads the merchant's users (`userApi.list()`, through `toItems`) and every rep (`customerApi.salesRep.queryAll`), once. The page calls it when a rep first opens. A failure is logged and lets the next call retry.
- `optionsFor(entry, entries)` gives the picker's options for one rep: the personal users (`apiUserType` not `api`). Those another rep has — in another organisation, or among this organisation's entries, drafts included (a rep marked for deletion frees its user) — are disabled, with "Already a sales rep". The rep's own saved user is always listed, even an API user or one gone from the list, or the next save would drop it, and is disabled only when another entry's draft has taken it since. The rules are `salesRepStudioOptions` in `app/utils/sales-rep.ts`.
- `nameOf(apiUsername)` gives the user's full name (or the username if it's not in the list): the rep page's title uses it for a new rep without a storefront login, and the Sales reps table uses it for a draft's name.

## Usage

```ts
const studioUsers = useSalesRepStudioUsers({
  salesOrganizationId: () => entityId.value,
});

studioUsers.load();
const options = studioUsers.optionsFor(entry, salesReps.entries.value);
```

## Type definitions

```ts
interface UseSalesRepStudioUsersOptions {
  salesOrganizationId: MaybeRefOrGetter<string>;
}

interface UseSalesRepStudioUsersReturnType {
  users: Ref<User[]>;
  load: () => Promise<void>;
  nameOf: (apiUsername: string) => string;
  optionsFor: (
    entry: SalesRepEntry,
    entries: SalesRepEntry[],
  ) => PlainDataItem[];
}
```

## Dependencies

- `useGeinsRepository` → `userApi.list`, `customerApi.salesRep.queryAll`
- `toItems` from `#shared/utils/sales-district`
- `salesRepStudioOptions` from `app/utils/sales-rep.ts`
