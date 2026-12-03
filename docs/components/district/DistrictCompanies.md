# `DistrictCompanies`

`DistrictCompanies` lists, read-only, the companies placed in a sales district. Used in [`DistrictPanel`](./DistrictPanel.md).

## Features

- Fetches `POST /wholesale/sales-districts/{id}/accounts/query` 20 at a time; "Show more" appends the next page
- Search box (debounced) on name and customer number, shown when the district has companies
- Each row links to the company page, with its customer number and an Inactive badge when the company is inactive
- Loading skeleton, inline error with Retry, and empty / no-match states
- Drops answers to a superseded search or district

## Usage

```vue
<template>
  <DistrictCompanies
    :district-id="district._id"
    :count="district.accountCount"
  />
</template>
```

## Props

### `districtId`

```ts
districtId: string;
```

The district whose companies to list. Changing it clears the search and reloads.

### `count`

```ts
count: number;
```

The district's `accountCount`, shown in the heading.
