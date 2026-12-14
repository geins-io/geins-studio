# `SalesOrganizationDialogDelete`

`SalesOrganizationDialogDelete` is the delete dialog for a sales organisation. The host decides up front whether the delete is allowed (`salesOrganizationDeleteCheck` in `app/utils/sales-organization.ts`) and the dialog opens in the right shape, so it never swaps from a confirm to an explanation. Delete is on every organisation, the default one included: only sales reps block it.

- **Allowed** (`check.blocked: false`): the standard [`DialogDelete`](/components/dialog/DialogDelete) confirm with a red Continue. When it's the merchant's last internal team (`check.lastInternal`), a warning says they have none left until they create another.
- **Has sales reps** (`check.blocked: true`): "Can't delete sales organisation", naming the rep count. Close, plus **Deactivate** when `check.canDeactivate` is set (the organisation is active). Deactivate emits `deactivate`; the host closes this dialog and opens [`SalesOrganizationDialogDeactivate`](./SalesOrganizationDialogDeactivate).

The list page builds the check from the row's `salesRepCount` and the internal rows; the edit page loads the rep and internal-team counts with the page, so the dialog opens straight away.

## Usage

```vue
<script setup lang="ts">
const check = ref<SalesOrganizationDeleteCheck>({
  blocked: false,
  canDeactivate: false,
  lastInternal: false,
});
const open = ref(false);
const openDelete = (row: SalesOrganizationList) => {
  check.value = salesOrganizationDeleteCheck(row, {
    salesRepCount: row.salesRepCount,
    internalCount: rows.value.filter((r) => r.type === 'internal').length,
  });
  open.value = true;
};
</script>

<template>
  <SalesOrganizationDialogDelete
    v-model:open="open"
    :name="row.name"
    :check="check"
    :sales-rep-count="row.salesRepCount"
    :loading="deleting"
    @confirm="confirmDelete"
    @deactivate="openDeactivate"
  />
</template>
```

## Props

| Prop            | Type                           | Default | Notes                                   |
| --------------- | ------------------------------ | ------- | --------------------------------------- |
| `open`          | `boolean` (`v-model:open`)     | `false` |                                         |
| `name`          | `string`                       | —       | Named in the reason and the warning.    |
| `check`         | `SalesOrganizationDeleteCheck` | —       | From `salesOrganizationDeleteCheck`.    |
| `salesRepCount` | `number`                       | `0`     | Pluralises the "has sales reps" reason. |
| `loading`       | `boolean`                      | `false` | Spinner on the delete confirm.          |

## Events

- `confirm` — the delete was confirmed.
- `deactivate` — Deactivate was clicked instead.
