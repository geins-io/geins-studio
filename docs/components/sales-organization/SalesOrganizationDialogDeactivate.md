# `SalesOrganizationDialogDeactivate`

`SalesOrganizationDialogDeactivate` asks before a sales organisation is deactivated, and says what that does: its sales reps can't sign in as reps until it's activated again, its districts and companies are kept, and past orders and quotations keep it as their sales organisation. Deactivating is a soft action, so the confirm button isn't red. Any organisation can be deactivated, the default team too: with `isDefault` set, the dialog adds that the next oldest active internal team becomes the default.

The list page opens it from the delete dialog's Deactivate and saves at once (`PATCH active: false`). The edit page opens it when the summary's Active switch is turned off, or from the delete dialog, and only changes the draft — Save stores it. Turning Active on again doesn't ask.

## Usage

```vue
<SalesOrganizationDialogDeactivate
  v-model:open="deactivateOpen"
  :name="organization.name"
  :loading="deactivating"
  @confirm="deactivate"
/>
```

## Props

| Prop        | Type                       | Default | Notes                           |
| ----------- | -------------------------- | ------- | ------------------------------- |
| `open`      | `boolean` (`v-model:open`) | `false` |                                 |
| `name`      | `string`                   | —       | Shown in the title.             |
| `isDefault` | `boolean`                  | `false` | Adds the default-team sentence. |
| `loading`   | `boolean`                  | `false` | Spinner on the confirm.         |

## Events

- `confirm` — Deactivate was clicked. The host closes the dialog.
