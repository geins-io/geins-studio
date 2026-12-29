# `SalesOrganizationRepDialogAdd`

`SalesOrganizationRepDialogAdd` is what **Add sales rep** opens on the Sales reps tab. It asks which way to add a rep:

- **Add new** — Continue emits `add-new`; the host opens a new rep ([`SalesOrganizationRepEdit`](/components/sales-organization/SalesOrganizationRepEdit.md)).
- **Choose from {company}** — only for a partner organisation linked to a company (`companyId`): pick people of that company.
- **Choose from your Studio users** — pick the merchant's own Studio users. They work in Studio only. A storefront login can still be switched on while the rep is a draft, but not once it's saved.

A picked way's list shows under its own card ([`FormInputRadioCards`](/components/form/input/FormInputRadioCards.md)'s `after` slot). Switching way drops the picks. The button reads "Add sales rep" or "Add {count} sales reps" and emits `add-people` or `add-studio-users`.

## The list

Both lists are a [`FormInputPickList`](/components/form/input/FormInputPickList.md) of name and email.

- Someone who is already a rep (`taken`) is a locked option: ticked, disabled, with **Already a sales rep**. They are never among the picks.
- "Everyone at {company}" or "Every Studio user" picks everyone who isn't a rep yet. During a search that row picks only the people who match.
- With nobody in the list, or everyone a rep already, one muted line says so instead.
- After a failed load the list shows only its error with Retry, and nobody counts as picked, since who's already a rep may be unknown.

## Where the people come from

The company's people are its buyers (`customerApi.company.get(companyId, { fields: ['buyers'] })`), read again on each open, offered once per email (`salesRepPeople` in `app/utils/sales-rep.ts`). The UI calls them people, not buyers. The Studio users come from the host ([`useSalesRepStudioUsers`](/composables/useSalesRepStudioUsers.md)): the dialog emits `load-studio-users` when that way is picked, and on Retry.

Why only a linked company: the API lets a person become a rep only of the organisation linked to their own company (another company's buyer gets 422). They keep their login and password, so a rep made this way needs no invite — the host turns each person into a draft with the storefront login, their own email, name and phone, and no Studio user (`salesRepDraftFromPerson`), and the page's Save creates it with their email as `user._id`.

## Usage

```vue
<SalesOrganizationRepDialogAdd
  v-model:open="addOpen"
  :organization-name="organization?.name ?? ''"
  :company-id="linkedCompanyId"
  :company-name="companyNames.get(linkedCompanyId) ?? linkedCompanyId"
  :taken-emails="studioUsers.takenEmails(salesReps.entries.value)"
  :studio-users="studioUsers.picksFor(salesReps.entries.value)"
  :studio-users-loading="studioUsers.loading.value"
  :studio-users-error="studioUsers.error.value"
  @add-new="addNew"
  @add-people="addPeople"
  @add-studio-users="addStudioUsers"
  @load-studio-users="studioUsers.load()"
/>
```

## Props

| Prop                 | Type                       | Default | Notes                                                                                             |
| -------------------- | -------------------------- | ------- | ------------------------------------------------------------------------------------------------- |
| `open`               | `boolean` (`v-model:open`) | `false` | Each open starts on Add new with nothing picked.                                                  |
| `organizationName`   | `string`                   | —       |                                                                                                   |
| `companyId`          | `string`                   | —       | The organisation's linked company; empty for none, which hides that way.                          |
| `companyName`        | `string`                   | —       |                                                                                                   |
| `takenEmails`        | `Set<string>`              | —       | Lowercase storefront logins that already belong to a rep, in any organisation or as a draft here. |
| `studioUsers`        | `SalesRepPick[]`           | —       | The personal Studio users, those already a rep marked `taken`.                                    |
| `studioUsersLoading` | `boolean`                  | `false` |                                                                                                   |
| `studioUsersError`   | `boolean`                  | `false` | The list, or who's already a rep, couldn't be read.                                               |

## Events

- `add-new` — Continue on Add new. The host closes the dialog and opens a new rep.
- `add-people` — `(people: SalesRepPerson[])`, the people picked (never a taken one). The host adds a draft for each and closes the dialog.
- `add-studio-users` — `(apiUsernames: string[])`, the Studio users picked (never a taken one). The host adds a draft for each (`salesRepDraftFromStudioUser`) and closes the dialog.
- `load-studio-users` — the Studio users are needed, or Retry was clicked.
