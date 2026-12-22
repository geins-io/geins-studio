# `SalesOrganizationRepPickList`

`SalesOrganizationRepPickList` is the list of people to pick new sales reps from, inside [`SalesOrganizationRepDialogAdd`](/components/sales-organization/SalesOrganizationRepDialogAdd.md): the linked company's people, or the merchant's Studio users.

An "Everyone" row with the number of people who aren't a rep yet, a search by name or email under it, then the people with name and email. The search sits under "Everyone" on purpose: it narrows the list only, so "Everyone" keeps meaning everyone, not everyone matching. Only the people scroll. Someone who is already a rep (`taken`) shows ticked and disabled, with **Already a sales rep**, and "Everyone" leaves them out.

While `loading` it shows skeleton rows, on `error` a message with Retry, and with nobody in it, or everyone taken, one muted line instead of the list.

## Usage

```vue
<SalesOrganizationRepPickList
  v-model="picked"
  :people="studioUsers"
  :loading="loading"
  :error="error"
  :all-label="$t('sales_organisations.add_rep_studio_everyone')"
  :empty-text="$t('sales_organisations.add_rep_studio_nobody')"
  :all-taken-text="$t('sales_organisations.add_rep_studio_all_taken')"
  :error-text="$t('sales_organisations.add_rep_studio_error')"
  @retry="load"
/>
```

## Props

| Prop           | Type                   | Default | Notes                                                                                                        |
| -------------- | ---------------------- | ------- | ------------------------------------------------------------------------------------------------------------ |
| `modelValue`   | `string[]` (`v-model`) | `[]`    | The picked rows' keys.                                                                                       |
| `people`       | `SalesRepPick[]`       | —       | `{ key, name, email, taken }` (`salesRepPersonPicks` and `salesRepStudioPicks` in `app/utils/sales-rep.ts`). |
| `allLabel`     | `string`               | —       | The "Everyone" row.                                                                                          |
| `emptyText`    | `string`               | —       | With nobody in the list.                                                                                     |
| `allTakenText` | `string`               | —       | With everyone a rep already.                                                                                 |
| `errorText`    | `string`               | —       | Next to Retry.                                                                                               |
| `loading`      | `boolean`              | `false` |                                                                                                              |
| `error`        | `boolean`              | `false` |                                                                                                              |

## Events

- `retry` — Retry was clicked after a failed load.
