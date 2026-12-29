# `SalesOrganizationGrants`

`SalesOrganizationGrants` is the **Companies they sell to** card on the sales organisation's **Companies** tab: the organisation's own grants. Every rep in the organisation can act for these, on top of their own grants. It's built like the product [`Selector`](/components/selector/Selector.md): a quick add in the header, a **Select** box with the picks as removable tags, and **Browse**.

## Features

- **Quick add** — [`CompanyQuickAdd`](/components/company/CompanyQuickAdd.md) over every company, leaving out the ones already picked and the ones a picked district gives (`isCoveredCompany`). A skeleton shows while the companies load.
- **Select box** — [`SelectorSelection`](/components/selector/SelectorSelection.md) with the districts and companies as its `lists`: a tag per picked district, then "and also", then one tag for all the picked companies ("2 manually selected companies"). Its remove takes them all; single ones are removed in Browse. With none: "No districts or companies selected yet."
- **Total** — "{n} companies in total" under the box: active companies in the picked districts plus the picked ones, each once (`grantedCompanyCount`). It's counted from the loaded company rows, so it follows unsaved picks; the page summary's **Reaches** stays the saved figure.
- **Browse** opens [`SelectorPanel`](/components/selector/SelectorPanel.md) on the same lists: districts with their number of active companies, companies with customer number and district. A company a picked district gives is ticked and locked, "Through {district}". Saving the panel drops it as a pick of its own, and a warning above the save button says so first (`coveredCompanies`). Keeping both would count the company twice, in the district and on its own.
- **Read-only grants** (`readOnly`, kept up to date by another system) can't be removed: ticked and locked in Browse, with a lock after the name ("Maintained in Visma" on hover, [`columnLocks`](/composables/useColumns.md#columnlocks)), no remove on a district's tag, and the companies tag's remove leaves them.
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
  :saved-grants="organization"
  @retry="companyOptions.load()"
/>
```

## Props

| Prop               | Type                                                 | Default | Notes                                                                         |
| ------------------ | ---------------------------------------------------- | ------- | ----------------------------------------------------------------------------- |
| `grants`           | `SalesOrganizationGrantIds` (`v-model:grants`)       | —       | The picks.                                                                    |
| `organizationName` | `string`                                             | —       | In the description.                                                           |
| `districts`        | `{ _id, name }[]`                                    | —       | Every district.                                                               |
| `companies`        | `CustomerCompanyOption[]`                            | —       | Every company, from [`useCompanyOptions`](/composables/useCompanyOptions.md). |
| `companiesLoading` | `boolean`                                            | —       |                                                                               |
| `companiesError`   | `boolean`                                            | —       | Shows the inline error.                                                       |
| `savedGrants`      | `Pick<SalesOrganization, 'districts' \| 'accounts'>` | —       | The saved grants, for their read-only flags.                                  |

## Events

- `retry` — Retry after a failed company load.
