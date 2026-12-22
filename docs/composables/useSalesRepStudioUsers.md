# `useSalesRepStudioUsers`

The Studio users a sales rep's **Studio** login is picked from, on the sales organisation page's rep page ([`SalesOrganizationRepEdit`](/components/sales-organization/SalesOrganizationRepEdit.md)). A rep's Studio login is its `apiUsername`: a Studio user's `_id`.

## Features

- `load()` reads the merchant's users (`userApi.list()`, through `toItems`) and every rep (`customerApi.salesRep.queryAll`), once. The page calls it when a rep first opens, and when Add sales rep offers the users. A failure is logged, sets `error` and lets the next call retry; `loading` is true meanwhile.
- `optionsFor(entry, entries)` gives the picker's options for one rep: the personal users (`apiUserType` not `api`). Those another rep has — in another organisation, or among this organisation's entries, drafts included (a rep marked for deletion frees its user) — are disabled, with "Already a sales rep". The rep's own saved user is always listed, even an API user or one gone from the list, or the next save would drop it, and is disabled only when another entry's draft has taken it since. The rules are `salesRepStudioOptions` in `app/utils/sales-rep.ts`.
- `picksFor(entries)` gives the rows of Add sales rep's Studio users list ([`SalesOrganizationRepDialogAdd`](/components/sales-organization/SalesOrganizationRepDialogAdd.md)): the personal users, `taken` by the same rule as the picker (`salesRepTakenStudioUsers`, `salesRepStudioPicks`).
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
  loading: Ref<boolean>;
  error: Ref<boolean>;
  load: () => Promise<void>;
  nameOf: (apiUsername: string) => string;
  optionsFor: (
    entry: SalesRepEntry,
    entries: SalesRepEntry[],
  ) => PlainDataItem[];
  picksFor: (entries: SalesRepEntry[]) => SalesRepPick[];
}
```

## Dependencies

- `useGeinsRepository` → `userApi.list`, `customerApi.salesRep.queryAll`
- `toItems` from `#shared/utils/sales-district`
- `salesRepStudioOptions`, `salesRepStudioPicks` and `salesRepTakenStudioUsers` from `app/utils/sales-rep.ts`
