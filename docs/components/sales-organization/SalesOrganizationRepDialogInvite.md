# `SalesOrganizationRepDialogInvite`

`SalesOrganizationRepDialogInvite` sends a saved sales rep an invite to set their storefront password. The admin picks the **channel** and **language**, and **Send** calls `POST /wholesale/sales-reps/{id}/invite` (`customerApi.salesRep.id(id).invite({ channelId, language })`) straight away — it isn't part of the organisation's Save. The rep gets that channel's password reset email, so the same dialog works as a resend or a password reset.

Each open starts from the channel Studio is set to (the account store's `currentChannel`), or the first channel, and the channel's default language when it's among the channel's active languages. Channels come from the account store, fetched on open if it has none. On success it toasts `entity_sent` (invite) with the email and channel, emits `sent` and closes. On failure it stays open and the global API error toast shows the API's reason (422 when the rep or its organisation is inactive, or the rep has no storefront user).

The rep page ([`SalesOrganizationRepEdit`](/components/sales-organization/SalesOrganizationRepEdit.md)) opens it from the Invite row under its Storefront login.

## Usage

```vue
<SalesOrganizationRepDialogInvite
  v-if="saved?.user"
  v-model:open="inviteOpen"
  :sales-rep-id="saved._id"
  :email="saved.user._id"
  :again="inviteSent"
  @sent="inviteSent = true"
/>
```

## Props

| Prop         | Type                       | Default | Notes                                                               |
| ------------ | -------------------------- | ------- | ------------------------------------------------------------------- |
| `open`       | `boolean` (`v-model:open`) | `false` |                                                                     |
| `salesRepId` | `string`                   | —       | The saved rep's id.                                                 |
| `email`      | `string`                   | —       | The rep's storefront login, which gets the email.                   |
| `again`      | `boolean`                  | `false` | An invite already went out in this session: the title says "again". |

## Events

- `sent` — the invite went out. The rep page shows "Sent" and **Send again** for the rest of the session: the API keeps no invite state.
