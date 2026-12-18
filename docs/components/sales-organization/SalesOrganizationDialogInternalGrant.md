# `SalesOrganizationDialogInternalGrant`

`SalesOrganizationDialogInternalGrant` asks on Save when districts or companies were added to an **internal** sales team: everyone in it, and anyone added later, can act for them. It only opens when something was added since the last save — removing grants, or saving a partner organisation, doesn't ask. Nothing is sent before it's confirmed.

It names what's being added (districts first) and, with reps, how many: "Saving lets every sales rep in {name} act for {list}, that's {n} sales reps today, including any that only connect through the API, and anyone you add later." The count is the active reps on screen, drafts included. It already holds the reps that connect only through the API: the API makes each API user from the organisation's old Sales reps field a sales rep (API username, no Sales Portal user) in the default internal team. Saving is the normal action here, so the button isn't red.

## Usage

```vue
<SalesOrganizationDialogInternalGrant
  v-model:open="internalGrantOpen"
  :name="organization.name"
  :added="addedGrantNames"
  :sales-rep-count="activeSalesRepCount"
  @confirm="saveAll"
/>
```

## Props

| Prop            | Type                       | Default | Notes                                   |
| --------------- | -------------------------- | ------- | --------------------------------------- |
| `open`          | `boolean` (`v-model:open`) | `false` |                                         |
| `name`          | `string`                   | —       | The organisation.                       |
| `added`         | `string[]`                 | —       | Names of what's added, districts first. |
| `salesRepCount` | `number`                   | —       | 0 leaves the rep count out.             |
| `loading`       | `boolean`                  | `false` | Spinner on Save.                        |

## Events

- `confirm` — Save was clicked. The host closes the dialog and saves.
