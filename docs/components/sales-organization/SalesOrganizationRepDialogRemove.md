# `SalesOrganizationRepDialogRemove`

`SalesOrganizationRepDialogRemove` asks before a sales rep is removed from the sales organisation page. It says the rep loses access to their customers, then lists the rest in an info box ([`Feedback`](/components/Feedback)), "What this affects", in short parts with small sub headers: quotations still show them (their name is saved on the quotation), and orders keep the sales organisation but lose the rep's name, which the API looks up from the rep on every read. To keep them on past orders, it suggests turning off **Active** instead. `DELETE /wholesale/sales-reps/{id}` also deletes the rep's grants, and their storefront login unless the person is an active buyer too — then they keep the login, but no longer as a rep. The dialog says the login is deleted unless they're an active buyer, and that the rep goes when the organisation is saved.

The Sales reps tab opens it from a saved rep's Remove action. For a rep with no storefront login (`storefront: false`) the **Storefront login** part is left out. Confirming only hides the rep ([`useSalesOrganizationReps`](/composables/useSalesOrganizationReps.md) `markForDeletion`); the page's Save deletes it, and leaving without saving brings it back. A draft rep is removed at once, without the dialog. The confirm button is a regular one, not red: nothing is deleted until Save.

## Usage

```vue
<SalesOrganizationRepDialogRemove
  v-model:open="removeOpen"
  :name="removing?.name ?? ''"
  @confirm="confirmRemove"
/>
```

## Props

| Prop         | Type                       | Default | Notes                                |
| ------------ | -------------------------- | ------- | ------------------------------------ |
| `open`       | `boolean` (`v-model:open`) | `false` |                                      |
| `name`       | `string`                   | —       | The rep's name as the list shows it. |
| `storefront` | `boolean`                  | `true`  | The rep has a storefront login.      |

## Events

- `confirm` — Remove was clicked. The host marks the rep and closes the dialog.
