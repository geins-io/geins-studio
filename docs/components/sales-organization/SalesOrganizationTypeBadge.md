# `SalesOrganizationTypeBadge`

`SalesOrganizationTypeBadge` shows a sales organisation's type as a tinted badge: **Internal** (info) or **External** (purple). The list page renders it in the Type column. The tones are `SALES_ORGANIZATION_TYPE_VARIANTS` (`app/utils/sales-organization.ts`), which the edit page's summary also uses for its Type badge row.

## Usage

```vue
<SalesOrganizationTypeBadge :type="organization.type" />
```

In a table cell, resolve it once and render it with `h` (see `app/pages/customers/sales-organisations/index.vue`):

```ts
const SalesOrganizationTypeBadge = resolveComponent(
  'SalesOrganizationTypeBadge',
);
typeCol.cell = ({ table, row }) =>
  h(
    'div',
    { class: getBasicCellStyle(table) },
    h(SalesOrganizationTypeBadge, { type: row.original.type }),
  );
```

## Props

### `type`

```ts
type: SalesOrganizationType; // 'internal' | 'external'
```

The label comes from `sales_organisations.type_{type}`. An unknown type falls back to the `neutral` tone.
