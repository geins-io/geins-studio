# `useSalesDistrictDelete`

The delete flow for a sales district, shared by the districts list's row menu and [`DistrictPanel`](/components/district/DistrictPanel.md). It picks the right dialog before opening [`DistrictDeleteDialog`](/components/district/DistrictDeleteDialog.md).

## Features

- `requestDelete(district, holders?)` checks the API's delete rule up front (`getDistrictDeleteBlock` in `#shared/utils/sales-district`): read-only and companies placed refuse at once; otherwise it fetches the holders (unless passed in) to find a rep's read-only grant and to name who loses the district. `checking` is true meanwhile.
- If the holders can't be fetched, the confirm still opens without the counts — the API refuses a read-only grant on its own.
- `confirmDelete()` deletes, shows the `entity_deleted` toast and closes the dialog; resolves `true` on success. Failures go to the global error toast.

## Usage

```ts
const {
  open,
  district,
  block,
  holders,
  checking,
  deleting,
  requestDelete,
  confirmDelete,
} = useSalesDistrictDelete();

async function onConfirm() {
  if (await confirmDelete()) refresh();
}
```

## Type definitions

```ts
interface UseSalesDistrictDeleteReturnType {
  open: Ref<boolean>;
  district: Ref<SalesDistrictSummary | undefined>;
  block: Ref<SalesDistrictDeleteBlock | null>;
  holders: Ref<SalesDistrictHolders | undefined>;
  checking: Ref<boolean>;
  deleting: Ref<boolean>;
  requestDelete: (
    district: SalesDistrictSummary,
    knownHolders?: SalesDistrictHolders,
  ) => Promise<void>;
  confirmDelete: () => Promise<boolean>;
}
```
