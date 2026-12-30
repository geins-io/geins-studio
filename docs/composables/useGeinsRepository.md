# `useGeinsRepository`

The `useGeinsRepository` composable provides pre-configured repository instances with the Geins API client automatically injected. It simplifies access to different domain-specific repositories (order, product, etc.) that are ready to use with the current Geins API configuration and offer standardized CRUD operations.

## Features

- Provides pre-configured repository instances for different domains
- Automatically injects the Geins API client
- Offers type-safe access to all repository methods

## Usage

### Basic Usage

```ts
// Access product repository for CRUD operations
const { productApi } = useGeinsRepository();

// Fetching data on page load - recommended to use useAsyncData
const { data, error, refresh } = await useAsyncData<Product[]>(
  'products-list',
  () => productApi.product.list(),
);

// Creating a new product
try {
  const newProduct = await productApi.product.create({
    name: 'New Product',
    price: 19.99,
  });
} catch (e) {
  console.error('Error creating product:', e);
}
```

## Properties and Methods

The composable exposes the following repository instances, each with their own set of methods for interacting with the Geins API. Read more about all basic CRUD methods in [API Repositories](/concepts/api-repositories).

### `accountApi`

Unified repository for all account-scoped endpoints: account details, channel CRUD with scoped sub-resources, and global list data (currencies, languages, markets).

#### `account`

`accountApi.account`

```ts
function get(): Promise<Account>;
```

#### `channel`

`accountApi.channel`

Full entity CRUD plus scoped sub-resources per channel.

```ts
function get(id: string, options?: ChannelApiOptions): Promise<Channel>;
function list(options?: ChannelApiOptions): Promise<ChannelListItem[]>;
function create(
  data: ChannelCreate,
  options?: ChannelApiOptions,
): Promise<Channel>;
function update(
  id: string,
  data: ChannelUpdate,
  options?: ChannelApiOptions,
): Promise<Channel>;
```

##### `id(channelId: string)`

`accountApi.channel.id(channelId)`

```ts
market.list(): Promise<ChannelMarket[]>;
payment.list(): Promise<ChannelPaymentMethod[]>;
payment.get(paymentId: string): Promise<ChannelPaymentMethod>;
mail.getTexts(mailType: string, language: string): Promise<ChannelMailType>;
mail.updateTexts(mailType: string, data: Partial<ChannelMailSettings>): Promise<ChannelMailType>;
mail.preview(mailType: string, language: string): Promise<unknown>;
resetStorefrontSchema(): Promise<Channel>;
```

#### `currency`

`accountApi.currency`

```ts
function list(): Promise<Currency[]>;
```

#### `language`

`accountApi.language`

```ts
function list(): Promise<Language[]>;
function get(id: string): Promise<Language>;
```

#### `market`

`accountApi.market`

```ts
function list(): Promise<Market[]>;
```

#### `payment`

`accountApi.payment`

```ts
function list(): Promise<ChannelPaymentMethod[]>;
```

### `orderApi`

```ts
function get(id: string, options?: OrderApiOptions): Promise<Order>;
function list(options?: OrderApiOptions): Promise<Order[]>;
function query(
  batchQuery: OrderBatchQuery,
  options?: OrderApiOptions,
): Promise<BatchQueryResult<Order>>;
```

### `productApi`

```ts
function get(id: string, options?: ProductApiOptions): Promise<Product>;
function list(options?: ProductApiOptions): Promise<BatchQueryResult<Product>>;
function create(data: ProductCreate, options?: ProductApiOptions): Promise<Product>;
function update(id: string, data: ProductUpdate, options?: ProductApiOptions): Promise<Product>;
function delete(id: string): Promise<void>;
function query(
  selection?: SelectorSelectionQueryBase,
  options?: ProductApiOptions,
): Promise<BatchQueryResult<Product>>;
```

#### `category`

`productApi.category`

```ts
function get(id: number): Promise<Category>;
function list(
  query?: Record<string, unknown>,
): Promise<BatchQueryResult<Category>>;
function query(ids: number[]): Promise<BatchQueryResult<Category>>;
```

#### `brand`

`productApi.brand`

```ts
function get(id: number): Promise<Brand>;
function list(
  query?: Record<string, unknown>,
): Promise<BatchQueryResult<Brand>>;
function query(ids: number[]): Promise<BatchQueryResult<Brand>>;
```

#### `priceList`

`productApi.priceList`

```ts
function get(id: string, options?: ProductPriceListApiOptions): Promise<ProductPriceList>;
function list(options?: ProductPriceListApiOptions): Promise<ProductPriceList[]>;
function create(data: ProductPriceListCreate, options?: ProductPriceListApiOptions): Promise<ProductPriceList>;
function update(id: string, data: ProductPriceListUpdate, options?: ProductPriceListApiOptions): Promise<ProductPriceList>;
function delete(id: string): Promise<void>;
```

##### `id(priceListId: string)`

`productApi.priceList.id(priceListId)`

```ts
function copy(options?: ProductPriceListApiOptions): Promise<ProductPriceList>;
function preview(
  price list: ProductPriceListUpdate,
  batchQuery?: BatchQuery,
  options?: ProductPriceListApiOptions,
): Promise<ProductPriceList>;
function previewPrice(
  price listProduct: PriceListProductPreview,
): Promise<PriceListProductPreviewResponse>;
```

### `customerApi`

Customer and company management API for creating, updating, and managing customer companies, buyers, and individual customers.

#### `company`

`customerApi.company`

```ts
function get(id: string, options?: CustomerCompanyApiOptions): Promise<CustomerCompany>;
function list(options?: CustomerCompanyApiOptions): Promise<CustomerCompany[]>;
function create(data: CustomerCompanyCreate, options?: CustomerCompanyApiOptions): Promise<CustomerCompany>;
function update(id: string, data: CustomerCompanyUpdate, options?: CustomerCompanyApiOptions): Promise<CustomerCompany>;
function delete(id: string): Promise<void>;
function salesCoverage(companyId: string, fetchOptions?: RepoFetchOptions): Promise<SalesCoverage>;
```

`salesCoverage` answers who sells to the company (`GET /wholesale/account/{id}/sales-coverage`): the active sales organisations and reps whose grants reach it, directly or through its district.

##### `tags`

`customerApi.company.tags`

```ts
function get(): Promise<string[]>;
```

##### `id(companyId: string)`

Has no methods itself but provides access to the following sub-repositories:

###### `buyer`

`customerApi.company.id(companyId).buyer`

```ts
function get(id: string): Promise<CompanyBuyer>;
function list(): Promise<CompanyBuyer[]>;
function create(data: CompanyBuyerCreate): Promise<CompanyBuyer>;
function update(id: string, data: CompanyBuyerUpdate): Promise<CompanyBuyer>;
function delete(id: string): Promise<void>;
function assign(id: string): Promise<void>;
```

#### `salesRep`

`customerApi.salesRep` — `ENTITIES.sales_rep`, so create, update and delete carry `errorContext` for the global error toast. DELETE also removes the rep's grants, and its storefront login unless the person is an active buyer too.

```ts
function create(data: SalesRepCreate): Promise<SalesRep>;
// PATCH: send `active` only when it changes; `apiUsername: ''` removes the Studio user
function update(id: string, data: SalesRepUpdate): Promise<SalesRep>;
function delete(id: string): Promise<void>;
// POST /wholesale/sales-reps/query — one page (pageSize at most 1000)
function query(
  body?: SalesRepQuery,
  fetchOptions?: RepoFetchOptions,
): Promise<PagedResult<SalesRep>>;
// Every page of `query` (1000 at a time, `fetchAllPages`), with no error toast
function queryAll(
  body?: Omit<SalesRepQuery, 'page' | 'pageSize'>,
): Promise<SalesRep[]>;
```

Use `queryAll` to read every matching rep instead of paging `query` by hand; a failed page rejects the whole call.

##### `id(salesRepId: string)`

`customerApi.salesRep.id(salesRepId).account` — the rep's direct company grants, one at a time; both are idempotent.

```ts
function add(accountId: string): Promise<void>; // PUT …/sales-reps/{id}/accounts/{accountId}
function remove(accountId: string): Promise<void>; // DELETE; a read-only grant answers 422
```

#### `validateVatNumber`

`customerApi.validateVatNumber`

```ts
function validateVatNumber(vatNumber: string): Promise<CustomerVatValidation>;
```

#### `customer`

`customerApi.customer`

```ts
function get(id: string): Promise<Customer>;
function list(): Promise<Customer[]>;
function create(data: CustomerCreate): Promise<Customer>;
function update(id: string, data: CustomerUpdate): Promise<Customer>;
function delete(id: string): Promise<void>;
```

### `userApi`

```ts
function get(id: string): Promise<User>;
function list(): Promise<User[]>;
function create(data: UserCreate): Promise<User>;
function update(id: string, data: UserUpdate): Promise<User>;
function delete(id: string): Promise<void>;
```

#### `me`

`userApi.me`

```ts
function get(): Promise<User>;
function update(id: string, data: UserProfileUpdate): Promise<User>;
```

##### `password`

`userApi.me.password`

```ts
function update(currentPassword: string, newPassword: string): Promise<void>;
```

#### `password`

`userApi.password`

```ts
// Emails a code. Pass an earlier `requestId` to send a new code for it.
function beginRestore(
  email: string,
  requestId?: string,
  fetchOptions?: RepoFetchOptions,
): Promise<PasswordRestoreRequest>;
function restoreWithCode(
  data: PasswordRestoreWithCode,
  fetchOptions?: RepoFetchOptions,
): Promise<void>;
// Completes a reset from an emailed link.
function restore(
  token: string,
  password: string,
  fetchOptions?: RepoFetchOptions,
): Promise<void>;
```

## Dependencies

This composable depends on:

1. **`$geinsApi`**: Accesses the Nuxt app context to retrieve the injected `$geinsApi` client.
2. **`@/utils/repos`**: Imports the repository factory functions that create domain-specific repository instances.

## Repository Pattern

The composable follows the repository pattern where each domain has its own repository with standardized methods:

- **CRUD Operations**: Create, Read, Update, Delete operations for entities
- **Domain-Specific Methods**: Specialized methods for each domain's unique requirements
- **Type Safety**: Full TypeScript support with proper typing for all operations

## Type Definitions

```ts
function useGeinsRepository(): UseGeinsRepositoryReturnType;

interface UseGeinsRepositoryReturnType {
  accountApi: ReturnType<typeof repo.account>;
  orderApi: ReturnType<typeof repo.order>;
  productApi: ReturnType<typeof repo.product>;
  userApi: ReturnType<typeof repo.user>;
  customerApi: ReturnType<typeof repo.customer>;
}
```
