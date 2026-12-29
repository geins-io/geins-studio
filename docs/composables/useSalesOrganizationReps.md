# `useSalesOrganizationReps`

The sales organisation's reps on its **Sales reps** tab — saved reps and unsaved drafts — and the part of the organisation's Save that writes them. Modelled on [`useCompanyPriceLists`](/composables/useCompanyPriceLists.md): nothing reaches the API until the page saves.

## Features

- `load()` reads the organisation's reps (`customerApi.salesRep.queryAll`, every page of `POST /wholesale/sales-reps/query`) and merges them in: unsaved edits, removals and drafts survive a reload. `loaded` turns true with the first read that succeeds. A failure sets `error` and keeps the entries, so the table shows its retry state.
- Each entry (`SalesRepEntry`) has a stable `key` (the rep's id, or `draft-…` until Save creates it, and still after), the `saved` rep and the `draft` the page edits (`SalesRepDraft`: `active`, `storefront`, `email`, names, `phone`, `apiUsername`, and the rep's own `districtIds` / `accountIds`, read-only grants included).
- `addDraft(start?, from?)` adds a new rep and returns its key — `from.personEmail` marks a draft made from the linked company's person, who keeps their own password (`salesRepsToInvite` leaves them out); `removeDraft(key)` drops a draft; `markForDeletion(key)` hides a saved rep until Save deletes it (`visibleEntries` leaves it out).
- `hasChanges` is true while Save has something to send (`isSalesRepEntryDirty`). Pass it to `useEntityEdit` as `externalChanges`, so the unsaved-changes indicator and the route guard cover reps.
- `save()` follows `salesRepSavePlan`: deletes, then updates, then creates, 4 calls at a time (`runPerItem`). Deletes and updates go first because they can free an email or Studio user a draft takes — its create would answer 409. Bodies come from `salesRepCreateBody` / `salesRepUpdateBody` in `app/utils/sales-rep.ts`; an update sends only what changed, and `active` only when it changed. A rep's grants follow its own create or `PATCH`: one replace-all `PUT` per changed list (`salesRepGrantUpdate`; a new rep's only when it has any), each keeping every read-only grant, or the API answers 422. The draft keeps its grant ids through the create or `PATCH` answer, and the reload after Save brings the saved grants in. A failed call keeps its entry as it was, so a retry re-sends only what failed. Resolves to what failed (`SalesRepSaveFailure[]`: the entry's `key`, the `error`, and `part`: the `rep`, its `removal`, or its `district` or `company` list when the rep itself was stored), empty when everything was saved. The calls suppress the global API error toast: the page names every failure in one toast.
- `awaitingInvite` holds the reps created here that still need an invite (`salesRepsToInvite`). They stay through a save that partly failed, so the next toast that says "saved" can name them. `settleInvites()` clears the list once the toast has, and `settleInvites(key)` takes out one rep whose invite is sent.

## Usage

```ts
const salesReps = useSalesOrganizationReps({
  salesOrganizationId: () => entityId.value,
});

useEntityEdit({
  // …
  externalChanges: salesReps.hasChanges,
});

// Save: the organisation first, then its reps.
await updateEntity();
if (salesReps.hasChanges.value) {
  // One toast either way: saved, or which reps weren't and why.
  const failures = await salesReps.save();
  if (failures.length) {
    toastPartlySaved(failures);
  } else {
    toastSaved(salesReps.awaitingInvite.value.length);
    salesReps.settleInvites();
  }
  await salesReps.load();
}
```

## Type definitions

```ts
interface UseSalesOrganizationRepsOptions {
  salesOrganizationId: MaybeRefOrGetter<string>;
}

interface UseSalesOrganizationRepsReturnType {
  entries: Ref<SalesRepEntry[]>;
  visibleEntries: ComputedRef<SalesRepEntry[]>;
  hasChanges: ComputedRef<boolean>;
  awaitingInvite: ComputedRef<SalesRepEntry[]>;
  loading: Ref<boolean>;
  loaded: Ref<boolean>;
  error: Ref<boolean>;
  load: () => Promise<void>;
  addDraft: (
    start?: Partial<SalesRepDraft>,
    from?: Pick<SalesRepEntry, 'personEmail'>,
  ) => string;
  removeDraft: (key: string) => void;
  markForDeletion: (key: string) => void;
  settleInvites: (key?: string) => void;
  save: () => Promise<SalesRepSaveFailure[]>;
}
```

## Dependencies

- `useGeinsRepository` → `customerApi.salesRep` (`queryAll`, `create`, `update`, `delete`, `id(id).districts.replace`, `id(id).accounts.replace`)
- `runPerItem` from `#shared/utils/bulk`
- `app/utils/sales-rep.ts`
