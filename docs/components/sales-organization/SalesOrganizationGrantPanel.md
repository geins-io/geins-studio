# `SalesOrganizationGrantPanel`

`SalesOrganizationGrantPanel` is the **Browse** panel of [`SalesOrganizationGrants`](/components/sales-organization/SalesOrganizationGrants.md): "Company selection", with **Districts** and **Companies** under "Select from" and a table of each. It's built on the same parts as the product [`SelectorPanel`](/components/selector/SelectorPanel.md) (a wide sheet, `LayoutSidebarNav`, a simple `TableView`), which handles products only.

## Features

- **Districts** — columns District and Companies (active companies in it).
- **Companies** — columns Company and District ("No district" when none), a search on name or customer number and an **Only companies in no district** switch (`filterCompanyOptions`). There's no Country: the company query has none.
- A company a picked district already gives shows checked and disabled, with "Through {district}" in the District column. The header checkbox picks the page's other rows.
- Each option shows how many are picked. The picks are a draft, started from `selection` on every open; Cancel drops it and **Save** emits it. The host drops a picked company that a picked district already gives.
- **Drop warning** — while the draft holds such companies, a warning above Save says so before saving: "{n} companies are already in {district} and will be removed." with one covering district, "{n} companies are already in the districts you picked and will be removed." with several (`coveredCompanies`, `app/utils/sales-organization-grants.ts`). The table gets shorter while it shows, so the body doesn't scroll.

The pick column isn't `TableView`'s own `select` column: that one tracks selection per loaded row, and the rows are filtered here, so picks hidden by the search would be dropped.

## Usage

```vue
<SalesOrganizationGrantPanel
  v-model:open="browseOpen"
  :selection="grants"
  :districts="districts"
  :district-counts="districtCompanyCounts(companies)"
  :companies="companies"
  @save="applyBrowse"
/>
```

## Props

| Prop             | Type                        | Default | Notes                             |
| ---------------- | --------------------------- | ------- | --------------------------------- |
| `open`           | `boolean` (`v-model:open`)  | `false` |                                   |
| `selection`      | `SalesOrganizationGrantIds` | —       | Where the draft starts.           |
| `districts`      | `{ _id, name }[]`           | —       |                                   |
| `districtCounts` | `Map<string, number>`       | —       | Active companies per district id. |
| `companies`      | `CustomerCompanyOption[]`   | —       | Every company.                    |

## Events

- `save` — `SalesOrganizationGrantIds`: the picks. The panel closes itself.
