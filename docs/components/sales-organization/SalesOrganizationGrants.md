# `SalesOrganizationGrants`

`SalesOrganizationGrants` is the **Companies they sell to** card on the sales organisation's **Companies** tab: the organisation's own grants. Every rep in the organisation can act for these, on top of their own grants. It's built like the product [`Selector`](/components/selector/Selector.md): a quick add in the header, a **Select** box with the picks as removable tags, and **Browse**.

## Features

- **Quick add** — [`CompanyQuickAdd`](/components/company/CompanyQuickAdd.md) over every company, leaving out the ones already picked and the ones a picked district gives (`isCoveredCompany`). A skeleton shows while the companies load.
- **Tags** — the picked districts as "{name} ({n})", where n is the district's active companies, then "and also", then the picked companies. Each has a remove. With none: "No districts or companies selected yet."
- **Total** — "{n} companies in total" under the box: active companies in the picked districts plus the picked ones, each once (`grantedCompanyCount`). It's counted from the loaded company rows, so it follows unsaved picks; the page summary's **Reaches** stays the saved figure.
- **Browse** opens [`SalesOrganizationGrantPanel`](/components/sales-organization/SalesOrganizationGrantPanel.md). Its Save replaces the picks, dropping a company a picked district already gives (`dropCoveredCompanies`); the panel warns about those above its Save (`coveredCompanies`). Keeping both would count the company twice, in the district and on its own.
- A failed company load shows an inline error with **Retry** (`retry`), and Browse stays off until the companies are in.

The picks are the page's draft ([`useSalesOrganizationGrants`](/composables/useSalesOrganizationGrants.md)): nothing is sent until the page's Save.

## Usage

```vue
<SalesOrganizationGrants
  v-model:grants="grantsDraft"
  :organization-name="organization.name"
  :districts="districts"
  :companies="companyOptions.options.value"
  :companies-loading="companyOptions.loading.value"
  :companies-error="companyOptions.error.value"
  :company-names="companyNames"
  @retry="companyOptions.load()"
/>
```

## Props

| Prop               | Type                                           | Default | Notes                                                                         |
| ------------------ | ---------------------------------------------- | ------- | ----------------------------------------------------------------------------- |
| `grants`           | `SalesOrganizationGrantIds` (`v-model:grants`) | —       | The picks.                                                                    |
| `organizationName` | `string`                                       | —       | In the description.                                                           |
| `districts`        | `{ _id, name }[]`                              | —       | Every district.                                                               |
| `companies`        | `CustomerCompanyOption[]`                      | —       | Every company, from [`useCompanyOptions`](/composables/useCompanyOptions.md). |
| `companiesLoading` | `boolean`                                      | —       |                                                                               |
| `companiesError`   | `boolean`                                      | —       | Shows the inline error.                                                       |
| `companyNames`     | `Map<string, string>`                          | —       | Names for picked companies while `companies` isn't in.                        |

## Events

- `retry` — Retry after a failed company load.
