# `LayoutSidebarUser`

`LayoutSidebarUser` is the sidebar footer — user avatar with name + email and a dropdown menu for account switching, profile, logout, and dark-mode toggle. Mounted inside [`LayoutSidebar`](/components/layout/sidebar/LayoutSidebar)'s footer.

## Features

- Avatar with initials fallback, plus name + email pulled from [`useUserStore`](/stores/user). Until the user has loaded (or while a failed load is retried), a `Skeleton` takes their place and the menu leaves out the user label; the menu, with log out, stays usable
- Account switcher submenu when the user has more than one account (`hasMultipleAccounts`) — calls [`useGeinsAuth().setAccount`](/composables/useGeinsAuth) and reloads to `/`. A `403` (no longer in that account) shows the "No access to this account" toast (`auth.account_not_allowed_*`) and reloads the account list; any other failure shows the generic error toast
- Profile link to `/account/profile`
- Logout via [`useGeinsAuth().logout`](/composables/useGeinsAuth)
- Dark / light mode toggle via Nuxt's `useColorMode`
- Mobile-aware menu placement (bottom on mobile, right on desktop) via `useSidebar().isMobile`

## Usage

This component is not designed to be used standalone — it's mounted inside [`LayoutSidebar`](/components/layout/sidebar/LayoutSidebar)'s footer. Customising the menu means editing this file directly.

## Dependencies

- shadcn-vue [`DropdownMenu`](/components/shadcn-vue) (with `Sub`/`Portal` variants), `Avatar`, `Skeleton`, `SidebarMenu`, `useSidebar`
- [`useGeinsAuth`](/composables/useGeinsAuth) — `session`, `setAccount`, `logout`
- [`useUserStore`](/stores/user) — `user` (loaded or not), identity + account list; `init()` reloads the list after a `403`
- [`usePageError`](/composables/usePageError) — `showErrorToast` on account-switch failure
- `useI18n` — the `403` toast's copy
- `useColorMode` (Nuxt color-mode module) — dark/light toggle
