# `DistrictCompanies`

`DistrictCompanies` picks the companies placed in a sales district. Used in [`DistrictPanel`](./DistrictPanel.md), which loads the data and saves the difference — this component only edits the picked ids.

## Features

- [`CompanyQuickAdd`](/components/company/CompanyQuickAdd.md) over every company — the shared company picker: each result shows its customer number and current district (or "No district"), marks a company that is a sales organisation with that organisation's name, and finds a company by name or customer number
- The picked companies as rows, newest pick first: link to the company page, customer number, an Inactive badge, and × to remove
- A company is in at most one district, so a warning names the companies that saving moves here from another district ("Moves from …" on their rows), and another names the ones left with no district
- Read-only placements (maintained in e.g. Monitor) show a lock with the source instead of ×; a read-only district hides the quick add and every ×
- Search on name and customer number once more than 20 are picked (it stays while a term is set); 20 rows at a time with "Show more"
- "Open in companies" links to the companies list filtered on the district (`?district={id}`)
- While the panel has unsaved changes (`dirty`) the company links and "Open in companies" are off — leaving the page would drop the picks without the unsaved-changes dialog
- Loading skeleton, inline error with Retry, and empty / no-match states — for the placed companies and, separately, for the quick add's companies

## Usage

```vue
<template>
  <DistrictCompanies
    v-model="pickedIds"
    :district-id="district._id"
    :companies="companies"
    :placed="placed"
    :read-only="district.readOnly"
    :count="district.accountCount"
    :dirty="isDirty"
    :loading="companiesLoading"
    :error="companiesError"
    @retry="loadCompanies(district._id)"
  />
</template>
```

## Props

### `districtId`

```ts
districtId: string;
```

The district being edited. Changing it clears the search.

### `companies`

```ts
companies: CustomerCompanyOption[];
```

Every company with its current district — the quick add's pool ([`useCompanyOptions`](/composables/useCompanyOptions.md)).

### `placed`

```ts
placed: SalesDistrictPlacedAccount[];
```

The district's saved companies, with `readOnly` and `source` per placement (`fetchPlacedCompanies`).

### `readOnly`

```ts
readOnly?: boolean;
```

A read-only district: nothing can be added or removed.

### `count`

```ts
count?: number;
```

The saved count, shown in the heading while loading.

### `dirty`

```ts
dirty?: boolean;
```

The panel has unsaved changes: turns the links off.

### `loading` / `error`

```ts
loading?: boolean;
error?: boolean;
```

The placed companies: show the skeleton, or the error state with Retry.

### `candidatesLoading` / `candidatesError`

```ts
candidatesLoading?: boolean;
candidatesError?: boolean;
```

The quick add's companies, loaded apart from the placed ones: a skeleton, or an inline error with Retry, in the quick add's place.

## v-model

```ts
modelValue: string[];
```

The picked company ids. Starts as the placed ids; the parent diffs it against `placed` with `diffDistrictCompanies`.

## Events

### `retry`

Emitted by the placed companies' Retry button.

### `retry-candidates`

Emitted by the quick add's Retry button.
