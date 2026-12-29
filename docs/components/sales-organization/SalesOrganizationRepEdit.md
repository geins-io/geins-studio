# `SalesOrganizationRepEdit`

`SalesOrganizationRepEdit` is the rep page inside the sales organisation's **Sales reps** tab: a header card with the rep's name, "Sells for {organisation}" and the **Active** switch, a **Works in** card (**Storefront**, with the person's details and the **Invite** row inside, and **Studio**, with the Studio user), the rep's own **Districts** and **Companies** ([`SalesOrganizationRepDistricts`](/components/sales-organization/SalesOrganizationRepDistricts.md), [`SalesOrganizationRepCompanies`](/components/sales-organization/SalesOrganizationRepCompanies.md)), the read-only **Can act for** list ([`SalesOrganizationRepReach`](/components/sales-organization/SalesOrganizationRepReach.md)) and, once saved, a **Changelog** card. It has no Save of its own: it edits the entry's draft (`v-model:draft`), which the organisation's Save writes ([`useSalesOrganizationReps`](/composables/useSalesOrganizationReps.md)). The form holds the details; the grant cards write `districtIds` and `accountIds` to the draft themselves.

## Works in

A sales rep owns no name, email or phone in the API: it points to a storefront login (the Sales Portal user, which holds them), a Studio user (`apiUsername`) or both. The card is built around where the person works:

- **Storefront** — a note that the details are the storefront account's own, so a change here shows everywhere, then first and last name, email and phone. On a new rep the note adds that an account with the same email becomes the rep and keeps its password, name and phone (the API ignores the typed ones). Last comes the Invite row. When a new rep also has a Studio user, that user's name, email and phone are filled in (`salesRepDetailsFromStudioUser`), whichever of the two comes first. What someone typed stays; picking another user replaces only what the first one filled in.
- **Studio** — the Studio user picker. Users who are already a rep are listed, but can't be picked. With nobody picked, a hint says the person has to be a user in Studio first; with a user and no storefront login, that the rep's name and email come from there.

While the rep is inactive (on screen), a line at the top of the card says nothing in it is in use.

## Rules

The form follows what `POST`/`PATCH /wholesale/sales-reps` accept. The rules live in `salesRepDraftIssues` (`app/utils/sales-rep.ts`), so the page can check a rep that isn't open before it saves; the form's Zod schema adds them as issues.

- A rep needs a storefront login, a Studio user or both. The error shows at the bottom of the Works in card once a login switch has been touched, or once Save asks.
- The **Storefront** login can only be set on a new rep: the switch shows locked on a saved one, with a tooltip saying why. To stop someone acting as a rep, turn off **Active**.
- A new rep's email can't belong to another rep, in any organisation (`takenEmails`): "Already a sales rep". It's also checked as soon as it's filled in from a Studio user.
- The email can't change after create, so a saved rep's shows read-only. Names and email are required, and checked on blur, only with a storefront login: they live on its user. Without one, the card title shows the saved rep's `displayName`, or the Studio user's name once one is picked (`salesRepDraftName`).
- The **Studio** switch is view state: it can be on before a user is picked. Turning it off clears `apiUsername`.

## Invite

Inside the Storefront switch, below the fields, an **Invite** row: an outlined `Item` with an icon, the title, a line of text and the send button on the right. On a new rep the text says to save first, and there's no button. On a saved rep, **Send invite** opens [`SalesOrganizationRepDialogInvite`](/components/sales-organization/SalesOrganizationRepDialogInvite.md), which sends the channel's password reset email at once, not on Save. After it goes out the row says "Sent" and the button **Send again**, for the rest of the session only: the API keeps no invite state, so there's no "Not invited" or "Last sent". The button is disabled, with the reason in the row, while the rep or its organisation is inactive, saved or on screen (`salesRepInviteBlock` in `app/utils/sales-rep.ts`): the route answers 422 to an inactive one, and an invite to someone being switched off makes no sense.

A reload or Save that brings a new `saved` rep resets the form to the entry's draft.

## Grants

The **Districts** and **Companies** cards edit the rep's own grants; the organisation's show on them too, and are changed on its Companies tab. A **Granted to** column says who holds each. They show the organisation as last saved (`organization`). A read-only rep grant shows locked with "Maintained in {source}" and stays in the draft, so every save sends it back. Save writes a changed list with a replace-all `PUT` after the rep's create or `PATCH` (create takes no grants).

Below them, **Can act for** lists every company the rep reaches through both, as last saved; while the page has unsaved changes it says so (`unsavedChanges`).

## Changelog

A saved rep's page ends with a **Changelog** card: [`ContentChangelog`](/components/content/ContentChangelog.md) with `changelogApi.getForEntity('salesrep', id)` — the changelog's name for a rep, not its `_type`. It loads when the rep is opened (one call per rep, not per organisation) and again when a Save changed the rep (its `saved` data differs, not just a new object from the reload). The organisation's own Changelog tab doesn't list rep changes.

## Usage

```vue
<SalesOrganizationRepEdit
  :ref="setSalesRepEditor(entry.key)"
  v-model:draft="entry.draft"
  :saved="entry.saved"
  :organization="organization"
  :studio-user-options="studioUsers.optionsFor(entry, salesReps.entries.value)"
  :studio-user-name="studioUsers.nameOf(entry.draft.apiUsername)"
  :studio-users="studioUsers.users.value"
  :taken-emails="studioUsers.takenEmails(salesReps.entries.value, entry.key)"
  :studio-by-default="organization?.type === 'internal'"
  :organization-active="organizationActive"
  :unsaved-changes="hasUnsavedChanges"
  :grant-options="salesRepGrantOptions"
/>
```

## Props

| Prop                 | Type                                | Default     | Notes                                                                                                                                                            |
| -------------------- | ----------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `draft`              | `SalesRepDraft` (`v-model:draft`)   | —           | Required. The entry's draft.                                                                                                                                     |
| `saved`              | `SalesRep`                          | `undefined` | The saved rep; none for a new one.                                                                                                                               |
| `organization`       | `SalesOrganization`                 | `undefined` | The saved organisation: its name ("Sells for {organisation}") and the grants every rep holds.                                                                    |
| `studioUserOptions`  | `PlainDataItem[]`                   | —           | The Studio picker's options ([`useSalesRepStudioUsers`](/composables/useSalesRepStudioUsers.md)).                                                                |
| `studioUserName`     | `string`                            | `''`        | The picked Studio user's name.                                                                                                                                   |
| `studioUsers`        | `User[]`                            | `[]`        | The Studio users: a new rep's storefront details start from the picked one's.                                                                                    |
| `takenEmails`        | `Set<string>`                       | empty       | Other reps' storefront logins, lowercase: a new rep's email can't be one.                                                                                        |
| `studioByDefault`    | `boolean`                           | `false`     | A new rep starts with the Studio switch on (the internal team).                                                                                                  |
| `organizationActive` | `boolean`                           | `true`      | The organisation is active, saved and on screen. Its reps can't get an invite otherwise.                                                                         |
| `unsavedChanges`     | `boolean`                           | `false`     | The page has unsaved changes: **Can act for** notes that it shows the last save.                                                                                 |
| `grantOptions`       | `UseSalesRepGrantOptionsReturnType` | —           | Required. The company and district lists the grant cards pick from ([`useSalesRepGrantOptions`](/composables/useSalesRepGrantOptions.md)), loaded once per page. |

## Events

- `invited`: the rep's invite went out. The page then leaves the rep out of the "needs an invite" count in its save toast.

## Exposed

- `validate(): Promise<boolean>` — validates every field and shows what's wrong. The page calls it on the rep it opens when a changed rep blocks Save.
