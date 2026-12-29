# `DistrictCompanies`

`DistrictCompanies` is the Companies card on the district page (`/customers/districts/[id]`): a quick add beside the title and a table of the companies placed in the district. It only edits the picked ids — [`useSalesDistrictCompanies`](/composables/useSalesDistrictCompanies.md) loads them and saves the difference with the page's Save.

## Features

- [`CompanyQuickAdd`](/components/company/CompanyQuickAdd.md) over every company — the shared company picker: each result shows its customer number and current district (or "No district"), marks a company that is a sales organisation with that organisation's name, and finds a company by name or customer number
- A [`TableView`](/components/table/TableView.md) of the picked companies, newest pick first: company (a link to its page), customer number, status and × to remove, with a search on name and customer number. 15 to a page; removing one keeps you on the page ([`keepPage`](/components/table/TableView.md#keeppage)), and adding one goes to page 1, where it shows
- A company is in at most one district, so a warning names the companies that saving moves here from another district, and another names the ones left with no district
- A read-only placement (maintained in e.g. Monitor) has a lock that names the source ([`columnLocks`](/composables/useColumns.md#columnlocks)), and its × is disabled; a read-only district hides the quick add and disables every ×
- Loading, error with Retry, and empty states — in the table for the placed companies and, separately, for the quick add's companies

## Usage

```vue
<script setup lang="ts">
const companies = useSalesDistrictCompanies({
  districtId: () => entityId.value,
});
const { picked, placed, changes } = companies;
const companyOptions = useCompanyOptions();
</script>

<template>
  <DistrictCompanies
    v-model="picked"
    :district-id="entityId"
    :companies="companyOptions.options.value"
    :placed="placed"
    :changes="changes"
    :read-only="readOnly"
    :loading="companies.loading.value"
    :error="companies.error.value"
    :candidates-loading="companyOptions.loading.value"
    :candidates-error="companyOptions.error.value"
    @retry="companies.load()"
    @retry-candidates="companyOptions.load()"
  />
</template>
```

## Props

### `districtId`

```ts
districtId: string;
```

The district being edited.

### `companies`

```ts
companies: CustomerCompanyOption[];
```

Every company with its current district — the quick add's pool ([`useCompanyOptions`](/composables/useCompanyOptions.md)).

### `placed`

```ts
placed: SalesDistrictPlacedAccount[];
```

The district's saved companies, with `readOnly` and `source` per placement.

### `changes`

```ts
changes: DistrictCompanyDiff;
```

What Save adds and removes (`{ add, remove }`, company ids). The two warnings come from it.

### `readOnly`

```ts
readOnly?: boolean;
```

A read-only district: nothing can be added or removed.

### `loading` / `error`

```ts
loading?: boolean;
error?: boolean;
```

The placed companies: the table's skeleton, or its error state with Retry.

### `candidatesLoading` / `candidatesError`

```ts
candidatesLoading?: boolean;
candidatesError?: boolean;
```

The quick add's companies, loaded apart from the placed ones: a skeleton in the quick add's place (first load only), or no quick add and an inline error with Retry above the table.

## v-model

```ts
modelValue: string[];
```

The picked company ids.

## Events

### `retry`

Emitted by the table's Retry button.

### `retry-candidates`

Emitted by the Retry button of the quick add's error.
