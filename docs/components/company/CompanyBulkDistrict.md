# `CompanyBulkDistrict`

`CompanyBulkDistrict` is the properties pane of the companies list's **Set district** bulk action: a radio list of the merchant's districts, then "No district". It only picks the value; the action in `app/pages/customers/companies/index.vue` runs it.

## Features

- **One choice.** Bound with `v-model` to a district id or `NO_DISTRICT` (`'none'`, from `#shared/utils/sales-district`). Run stays disabled until something is picked.
- **Read-only districts** show with a lock and their source ("Maintained in Monitor") but can't be picked: the API takes no company into them.
- **No fetch.** The page passes the districts it already loads for the column and filter (`customerApi.salesDistrict.list()`).

## Usage

```ts
const CompanyBulkDistrict = resolveComponent('CompanyBulkDistrict');

const setDistrictAction = computed<BulkAction<string | undefined>>(() => ({
  key: 'set-district',
  label: t('customers.set_district'),
  icon: 'MapPinned',
  component: CompanyBulkDistrict,
  componentProps: { districts: districts.value },
  isValid: (value) => !!value,
  // …perItem, run, successMessage
}));
```

## Props

| Prop         | Type                                                               | Description                                 |
| ------------ | ------------------------------------------------------------------ | ------------------------------------------- |
| `districts`  | `Pick<SalesDistrict, '_id' \| 'name' \| 'readOnly' \| 'source'>[]` | The options, in the order given.            |
| `modelValue` | `string \| undefined`                                              | A district id, or `'none'` for no district. |

## Related

- [`useBulkRunner`](/composables/useBulkRunner) — the per-item mode the action runs in
- [`ListBulkActionSheet`](/components/list/bulk/ListBulkActionSheet) — hosts the pane
- [Customers → Districts](/domains/customers#key-concepts)
