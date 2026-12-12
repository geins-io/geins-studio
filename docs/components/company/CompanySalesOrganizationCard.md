# `CompanySalesOrganizationCard`

`CompanySalesOrganizationCard` is the company page's **Sells for us** card: shown when the company is also a sales organisation (the account's `salesOrganizationId`). It names the organisation and how far it reaches, and links to it. It only reads: the link is made and ended from the sales organisation page.

## Features

- **Name and badges.** The organisation's name links to its edit page (`entityEditUrl('sales_organisation', id)`), followed by its type ([`SalesOrganizationTypeBadge`](/components/sales-organization/SalesOrganizationTypeBadge)) and, when it's inactive, an inactive `StatusBadge`.
- **One reach line.** Its rep count (active and inactive), then the districts and companies granted to it directly: "2 sales reps. Sells to 3 districts and 1 company." With nothing at all it says "No sales reps, districts or companies yet." A `null` rep count (the count failed) leaves the reps sentence out.
- **Open sales organisation.** A header button to the same page.

## Usage

The page loads the organisation with [`useCompanySales`](/composables/useCompanySales)'s `loadSalesOrganization`, and shows the card only once it's there:

```vue
<CompanySalesOrganizationCard
  v-if="!createMode && salesOrganization"
  :organization="salesOrganization"
  :sales-rep-count="salesOrganizationRepCount"
/>
```

## Props

```ts
defineProps<{
  organization: SalesOrganization;
  /** `null` when the count couldn't be read: the reps sentence is left out. */
  salesRepCount: number | null;
}>();
```
