# `ContentAddressForm`

VeeValidate-integrated address form block that renders all standard address fields in a responsive grid. Designed to be embedded inside an existing VeeValidate `<Form>` context.

## Features

- Renders `addressLine1/2`, `zip`, `city`, `country`, `region`, `firstName`, `lastName`, `email`, `phone`
- Company is optional: the API saves a blank one as the company's name, and the field says so
- Supports a `formInputPrefix` for nested field paths (e.g. `'billing'` → field name `'billing.addressLine1'`)
- `addressType` is forwarded to HTML `autocomplete` attributes for browser autofill
- Country field uses [`FormInputCountrySelect`](/components/form/input/FormInputCountrySelect)
- `locked` shows the company and address fields as read-only, and leaves the contact person editable
- Optional `disableTeleport` for country select (use when inside a `Sheet`)

## Usage

### Basic Usage

```vue
<script setup lang="ts">
// Assumes a VeeValidate Form with a matching Zod schema
</script>

<template>
  <Form>
    <ContentAddressForm address-type="shipping" />
  </Form>
</template>
```

### Nested field path

```vue
<template>
  <Form>
    <!-- Fields will be named billing.addressLine1, billing.zip, etc. -->
    <ContentAddressForm address-type="billing" form-input-prefix="billing" />
  </Form>
</template>
```

## Props

### `addressType`

```ts
addressType?: AddressType
```

- **Type:** `AddressType` (`'billing' | 'shipping'`)
- **Default:** `undefined`
- **Description:** Used as a prefix in HTML `autocomplete` attributes and as part of the field path when no `formInputPrefix` is given.

### `formInputPrefix`

```ts
formInputPrefix?: string
```

- **Type:** `string`
- **Default:** `undefined`
- **Description:** Dot-notation prefix prepended to all field names (e.g. `'customer'` → `'customer.shipping.addressLine1'`).

### `disableTeleport`

```ts
disableTeleport?: boolean
```

- **Type:** `boolean`
- **Default:** `false`
- **Description:** Disables portal teleportation on the country select dropdown. Set to `true` when this form is inside a `Sheet` or `Dialog` to prevent z-index stacking issues.

### `locked`

```ts
locked?: boolean
```

- **Type:** `boolean`
- **Default:** `false`
- **Description:** For an address another system maintains (`readOnly`). Company, street, zip, city, region and country become [`FormInputLocked`](/components/form/input/FormInputLocked); names, email and phone stay editable. Validate it with `lockedAddressSchema` from [`useCustomerCompanies`](/composables/useCustomerCompanies), so an empty locked field doesn't block the save.

## Dependencies

- [`FormGrid`](/components/form/FormGrid), [`FormGridWrap`](/components/form/FormGridWrap)
- [`FormInputCountrySelect`](/components/form/input/FormInputCountrySelect)
- [`ContentCardHeader`](/components/content/ContentCardHeader) — contact person sub-section heading
- shadcn-vue [`Input`](/components/shadcn-vue), VeeValidate `FormField` / `FormItem`
