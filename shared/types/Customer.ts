import type {
  CreateEntity,
  UpdateEntity,
  ResponseEntity,
  EntityBase,
  ApiOptions,
  Tooltip,
  Address,
  AddressCreate,
  AddressUpdate,
  ProductPriceList,
  PriceListContent,
  Price,
} from './index';

// Customer Company types
export interface CustomerCompanyBase {
  name: string;
  active: boolean;
  vatNumber: string;
  externalId: string;
  channels: string[];
  tags: string[];
  exVat: boolean;
  limitedProductAccess: boolean;
  meta?: Record<string, unknown>;
}

export interface CustomerCompanyCreate extends CreateEntity<CustomerCompanyBase> {
  buyers: CompanyBuyerCreate[];
  addresses: AddressCreate[];
  /** @deprecated Grant reps through `salesRep.id(id).account`. */
  salesReps?: string[];
  priceLists: string[];
  /** The district to place the company in. Left out keeps it; `''` takes it out. */
  salesDistrictId?: string;
}

export interface CustomerCompanyUpdate extends UpdateEntity<CustomerCompanyBase> {
  buyers?: CompanyBuyerUpdate[];
  addresses?: AddressUpdate[];
  /** @deprecated Grant reps through `salesRep.id(id).account`. */
  salesReps?: string[];
  priceLists: string[];
  /** The district to place the company in. Left out keeps it; `''` takes it out. */
  salesDistrictId?: string;
}

export interface CustomerCompany extends ResponseEntity<CustomerCompanyBase> {
  buyers: CompanyBuyer[];
  /** @deprecated Use `company.salesCoverage(id)`; lists API users with a direct grant only. */
  salesReps: CustomerSalesRep[];
  addresses: Address[];
  priceLists: CustomerPriceList[];
  creditLimit?: number | null;
  creditLimitCurrency?: string;
  /** The district the company is placed in. Empty for none. */
  salesDistrictId?: string;
  /** The sales organisation this company is (its `accountId`), not who sells to it. Empty for none. */
  salesOrganizationId?: string;
}

export type CustomerCompanyFieldsFilter =
  | 'all'
  | 'default'
  | 'addresses'
  | 'salesreps'
  | 'buyers'
  | 'pricelists';

export type CustomerCompanyApiOptions = ApiOptions<CustomerCompanyFieldsFilter>;

export interface CustomerCompanyList
  extends
    Omit<CustomerCompany, 'salesReps' | 'buyers' | 'priceLists'>,
    EntityBase {
  companyGroups: Tooltip;
  salesReps: Tooltip;
  buyers: Tooltip;
  priceLists: Tooltip;
  /** The district's name; '–' when none. */
  salesDistrict: string;
  /** The name of the sales organisation the company is; '–' when none. */
  linkedSalesOrganization: string;
}

export interface CustomerCompanySummaryBase {
  name: string;
  /** Customer number. Empty when none. */
  externalId: string;
  active: boolean;
  /** Empty when the company is in no district. */
  salesDistrictId: string;
  salesDistrictName: string;
  /** Set when the company is a sales organisation itself. */
  salesOrganizationId?: string;
}
/** A row of `POST /wholesale/account/query`. */
export type CustomerCompanySummary = ResponseEntity<CustomerCompanySummaryBase>;

/** A company in a picker that places or grants companies. */
export interface CustomerCompanyOption extends CustomerCompanySummary {
  /** The name of the sales organisation the company is, when it's known. */
  salesOrganizationName?: string;
}

/** What a company picker narrows its load on: the API's own filters. */
export type CustomerCompanyOptionsFilter = Pick<
  CustomerCompanyQuery,
  'search' | 'inNoSalesDistrict'
>;

/** Body of `POST /wholesale/account/query`. */
export interface CustomerCompanyQuery {
  /** Name or customer number. */
  search?: string;
  active?: boolean;
  salesDistrictIds?: string[];
  inNoSalesDistrict?: boolean;
  page?: number;
  pageSize?: number;
}

/** The companies list's filter-kit state. */
export interface CustomerCompanyListFilters {
  /** District ids, and/or `NO_DISTRICT` for companies in none. */
  district?: string[];
  /** One rep id: the companies it can act for. */
  salesRep?: string[];
  /** One organisation id: the companies its active reps can act for. */
  salesOrganization?: string[];
  /** `SELLS_FOR_US.yes` or `.no`: whether the company is a sales organisation itself. */
  sellsForUs?: string[];
}

export interface CustomerSalesRepBase {
  firstName: string;
  lastName: string;
  phone: string;
  accountIds: string[];
}

export type CustomerSalesRepCreate = CreateEntity<CustomerSalesRepBase>;
export type CustomerSalesRepUpdate = UpdateEntity<CustomerSalesRepBase>;
export type CustomerSalesRep = ResponseEntity<CustomerSalesRepBase>;

export interface CompanyBuyerBase {
  active?: boolean;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  accountId?: string;
  priceLists?: ProductPriceList[];
  restrictToDedicatedPriceLists?: boolean;
}

export interface CompanyBuyerCreate extends Omit<
  CreateEntity<CompanyBuyerBase>,
  'priceLists'
> {
  _id: string; // TODO: Remove when fixed
  priceLists?: string[];
}

export interface CompanyBuyerUpdate extends Omit<
  UpdateEntity<CompanyBuyerBase>,
  'priceLists'
> {
  _id?: string; // TODO: Remove when fixed
  priceLists?: string[];
}

export type CompanyBuyer = ResponseEntity<CompanyBuyerBase>;

export interface CompanyBuyerList
  extends Omit<CompanyBuyer, 'priceLists'>, EntityBase {
  priceLists: Tooltip;
}

export interface CustomerVatValidation {
  /** `null` when VIES is down; `valid` is then `false` without an answer. */
  vatNumber: string | null;
  countryCode: string | null;
  valid: boolean;
  name: string;
  address: string;
}

export interface CustomerOrder {
  _id: string;
  created: string;
  channel: string;
  buyer?: Tooltip;
  sumIncVat: Price;
  sumExVat: Price;
  customerCompany?: string;
  priceLists?: Tooltip;
  items?: number;
  status: string;
}

export type CustomerPriceList = Omit<
  ProductPriceList,
  | 'products'
  | 'rules'
  | 'productSelectionQuery'
  | 'autoAddProducts'
  | 'forced'
  | 'dateCreated'
>;

/** One of the company's own lists on its Pricing tab, saved or an unsaved draft. */
export interface CompanyPriceListEntry {
  /** The list's `_id`, or `draft-…` for a draft; kept after a create so its editor stays mounted. */
  key: string;
  /** The server copy; a draft has none until "Save company" creates it. */
  saved?: CustomerPriceList;
  channel: string;
  currency: string;
  active: boolean;
  readOnly: boolean;
  productCount: number;
  /** The editor's content and dirty state (`v-model`). */
  content?: PriceListContent;
  contentDirty: boolean;
  /** A draft started from another list keeps that list's; a new list is ex VAT. */
  exVat?: boolean;
  /** A saved list the user deleted: hidden, and "Save company" deletes it. */
  markedForDeletion?: boolean;
}

/** A row of the company's price list table: one `CompanyPriceListEntry`. */
export interface CompanyPriceListRow {
  key: string;
  /** The channel's name. */
  channel: string;
  currency: string;
  productCount: number;
  active: boolean;
  readOnly: boolean;
  /** The name of the system that maintains a read-only list, when it's known. */
  source: string;
  /** Not saved yet: "Save company" creates it. */
  draft: boolean;
}
