# `useSalesRepStudioUsers`

The Studio users a sales rep's **Studio** login is picked from, on the sales organisation page's rep page ([`SalesOrganizationRepEdit`](/components/sales-organization/SalesOrganizationRepEdit.md)). A rep's Studio login is its `apiUsername`: a Studio user's `_id`.

## Features

- `loadUsers()` reads the merchant's users (`userApi.list()`, through `toItems`), once: enough for names and emails. The page calls it when the Sales reps tab is first shown, for the table's Email column.
- `load()` reads the users (the same single read) and every rep (`customerApi.salesRep.queryAll`), once, to know who's taken. The page calls it when a rep first opens, and when Add sales rep offers the users. A failure is logged, sets `error` and lets the next call retry; `loading` is true meanwhile.
- `optionsFor(entry, entries)` gives the picker's options for one rep: the personal users (`apiUserType` not `api`). Those another rep has — in another organisation, or among this organisation's entries, drafts included (a rep marked for deletion frees its user) — are disabled, with "Already a sales rep". Each label is "{name} – {email}". Until the read of every rep has settled, only the rep's own user is offered, since anyone else might be taken. The rep's own saved user is always listed, even an API user or one gone from the list, or the next save would drop it, and is disabled only when another entry's draft has taken it since. The rules are `salesRepStudioOptions` in `app/utils/sales-rep.ts`.
- `picksFor(entries)` gives the rows of Add sales rep's Studio users list ([`SalesOrganizationRepDialogAdd`](/components/sales-organization/SalesOrganizationRepDialogAdd.md)): the personal users, `taken` by the same rule as the picker (`salesRepTakenStudioUsers`, `salesRepStudioPicks`).
- `takenEmails(entries, ownKey?)` gives the storefront logins that already belong to a rep, lowercase: other organisations' and these entries' (`salesRepTakenEmails`), but not the entry with `ownKey`. A new rep can't use one (the API answers 409), so the rep page, Save and Add sales rep check it. `loadTaken()` does only that read of every rep, shared with `load()`, and `loadTaken({ again: true })` repeats it; without it, only this organisation's are known.
- `nameOf(apiUsername)` gives the user's full name (or the username if it's not in the list): the rep page's title uses it for a rep without a storefront login, and the Sales reps table uses it for a rep whose Studio user was just picked (`salesRepDraftName`).

## Usage

```ts
const studioUsers = useSalesRepStudioUsers({
  salesOrganizationId: () => entityId.value,
});

// The Sales reps tab is shown: names and emails.
studioUsers.loadUsers();

// A rep opens, or Add sales rep offers the users: who's taken, too.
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
  loadUsers: () => Promise<void>;
  load: () => Promise<void>;
  loadTaken: (options?: { again?: boolean }) => Promise<void>;
  nameOf: (apiUsername: string) => string;
  optionsFor: (
    entry: SalesRepEntry,
    entries: SalesRepEntry[],
  ) => PlainDataItem[];
  picksFor: (entries: SalesRepEntry[]) => SalesRepPick[];
  takenEmails: (entries: SalesRepEntry[], ownKey?: string) => Set<string>;
}
```

## Dependencies

- `useGeinsRepository` → `userApi.list`, `customerApi.salesRep.queryAll`
- `toItems` from `#shared/utils/sales-district`
- `salesRepStudioOptions`, `salesRepStudioPicks`, `salesRepTakenEmails` and `salesRepTakenStudioUsers` from `app/utils/sales-rep.ts`
