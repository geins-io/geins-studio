# `CompanyQuickAdd`

`CompanyQuickAdd` is the quick add for every picker that places or grants companies — the district panel today ([`DistrictCompanies`](/components/district/DistrictCompanies.md)), the sales organisation's and the sales rep's grants next. It's [`SelectorQuickAdd`](/components/selector/SelectorQuickAdd.md) with one way of showing a company. Load the companies with [`useCompanyOptions`](/composables/useCompanyOptions.md).

## Features

- Each row reads **{name}**, then, muted, "{customer number} · {district}" — "No district" when the company is in none (`companyOptionMeta`). Rows show no country or city: the query has neither
- A company that **is** a sales organisation carries a badge with a building icon and the organisation's name (the generic "Sales organisation" when the organisations didn't load)
- The search matches each row's text, so it finds a company by name or customer number (and by the district or organisation shown beside it)
- Picked companies show a check; picking one again emits `remove`
- Leaving companies out (e.g. those a granted district already covers) is the caller's: pass only the ones to offer

## Usage

```vue
<script setup lang="ts">
const { options: companies, load } = useCompanyOptions();
const picked = ref<string[]>([]);

onMounted(() => load());
</script>

<template>
  <CompanyQuickAdd
    :companies="companies"
    :selection="picked"
    @add="picked = [$event, ...picked]"
    @remove="picked = picked.filter((id) => id !== $event)"
  />
</template>
```

## Props

| Prop        | Type                      | Description                                                        |
| ----------- | ------------------------- | ------------------------------------------------------------------ |
| `companies` | `CustomerCompanyOption[]` | The companies to offer, from `useCompanyOptions`.                  |
| `selection` | `string[]`                | The picked company ids: checked, and picking one again removes it. |

`class`, `data-test` and other attributes go to the `SelectorQuickAdd` root.

## Events

| Event    | Payload      | When                      |
| -------- | ------------ | ------------------------- |
| `add`    | `id: string` | A company not yet picked. |
| `remove` | `id: string` | A picked company, again.  |

## Related

- [`useCompanyOptions`](/composables/useCompanyOptions.md) — loads the companies, and the pure helpers behind the row
- [`SelectorQuickAdd`](/components/selector/SelectorQuickAdd.md)
- [Customers → Company picker](/domains/customers#key-concepts)
