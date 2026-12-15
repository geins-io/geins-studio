# `SalesOrganizationRepDialogAdd`

`SalesOrganizationRepDialogAdd` is what **Add sales rep** opens on the Sales reps tab of a partner organisation that's linked to a company. It asks which of two ways to add a rep:

- **Add new** — Continue emits `add-new`; the host opens a new rep ([`SalesOrganizationRepEdit`](/components/sales-organization/SalesOrganizationRepEdit.md)), as Add does on any other organisation.
- **Choose from {company}** — pick people of the linked company: one or more, or the **Everyone at {company}** row. The search sits under that row on purpose, so "Everyone" keeps meaning everyone, not everyone matching the search; only the list scrolls. A person whose email is already a rep or a draft on the page shows ticked and disabled, with **Already a sales rep**, and "Everyone" leaves them out. The button reads "Add sales rep" or "Add {count} sales reps" and emits `add-people`.

The people are the company's buyers (`customerApi.company.get(companyId, { fields: ['buyers'] })`), read again on each open, offered once per email (`salesRepPeople` in `app/utils/sales-rep.ts`; the search is `filterSalesRepPeople`). The UI calls them people, not buyers. While they load the list shows skeleton rows; a failed read shows an error with Retry. A company with nobody, or with everyone already a rep, says so instead of the list.

Why only a linked company: the API lets a person become a rep only of the organisation linked to their own company (another company's buyer gets 422). They keep their login and password, so a rep made this way needs no invite — the host turns each person into a draft with the storefront login, their own email, name and phone, and no Studio user (`salesRepDraftFromPerson`), and the page's Save creates it with their email as `user._id`.

## Usage

```vue
<SalesOrganizationRepDialogAdd
  v-model:open="addOpen"
  :organization-name="organization?.name ?? ''"
  :company-id="linkedCompanyId"
  :company-name="companyNames.get(linkedCompanyId) ?? linkedCompanyId"
  :taken-emails="salesRepTakenEmails(salesReps.entries.value)"
  @add-new="addNew"
  @add-people="addPeople"
/>
```

## Props

| Prop               | Type                       | Default | Notes                                                                              |
| ------------------ | -------------------------- | ------- | ---------------------------------------------------------------------------------- |
| `open`             | `boolean` (`v-model:open`) | `false` | Each open starts on Add new with nothing picked.                                   |
| `organizationName` | `string`                   | —       |                                                                                    |
| `companyId`        | `string`                   | —       | The organisation's linked company.                                                 |
| `companyName`      | `string`                   | —       |                                                                                    |
| `takenEmails`      | `Set<string>`              | —       | Lowercase storefront logins of the page's reps and drafts (`salesRepTakenEmails`). |

## Events

- `add-new` — Continue on Add new. The host closes the dialog and opens a new rep.
- `add-people` — `(people: SalesRepPerson[])`, the people picked (never a taken one). The host adds a draft for each and closes the dialog.
