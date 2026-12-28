import type {
  CreateEntity,
  UpdateEntity,
  ResponseEntity,
  EntityBase,
  Tooltip,
} from './index';

/**
 * `internal` is a team of the merchant's own sales staff (a merchant can have
 * several); `external` is a company that sells on the merchant's behalf. Fixed
 * at create: the API refuses a change.
 */
export type SalesOrganizationType = 'internal' | 'external';

/**
 * Which orders and quotations the organisation's reps see of the companies
 * they can act for: what is attributed to the rep, also what is stamped with
 * the organisation, or everything.
 */
export type SalesRepVisibility = 'own' | 'organization' | 'all';

/**
 * A district or company granted to a sales organisation (or a sales rep).
 * `_id` is the district's or the company's id.
 */
export interface SalesGrantBase {
  /** `sonora` for one made through the API, `monitor` for an imported one. */
  source: string;
  /** The source system maintains it; it can't be removed on its own. */
  readOnly: boolean;
}
export type SalesGrant = ResponseEntity<SalesGrantBase>;

/** The districts and companies granted, by id: what the replace-all `PUT`s send. */
export interface SalesOrganizationGrantIds {
  districtIds: string[];
  accountIds: string[];
}

/** One of the organisation's grant lists that Save couldn't store. */
export interface SalesOrganizationGrantSaveFailure {
  /** The list, as its i18n key. */
  part: 'district' | 'company';
  error: unknown;
}

export interface SalesOrganizationBase {
  name: string;
  type: SalesOrganizationType;
  active: boolean;
  /** The company the organisation is, as a customer. External only; empty for none. */
  accountId?: string;
  /** The merchant's own labels, ordered by name. A write replaces the list. */
  tags: string[];
  /** Left out on a write, the API default applies. */
  salesRepVisibility?: SalesRepVisibility;
}

export type SalesOrganizationCreate = CreateEntity<SalesOrganizationBase>;
export type SalesOrganizationUpdate = UpdateEntity<SalesOrganizationBase>;

export interface SalesOrganization extends ResponseEntity<SalesOrganizationBase> {
  /** The oldest active internal team. When it goes, the next oldest takes over. */
  isDefault: boolean;
  salesRepVisibility: SalesRepVisibility;
  districts: SalesGrant[];
  /** Companies granted directly. */
  accounts: SalesGrant[];
  createdAt: string;
  modifiedAt: string;
}

/** A row of `POST /wholesale/sales-organizations/query`. */
export interface SalesOrganizationSummary extends ResponseEntity<SalesOrganizationBase> {
  isDefault: boolean;
  salesRepVisibility: SalesRepVisibility;
  /** Active and inactive reps. */
  salesRepCount: number;
  districtCount: number;
  /** Companies granted directly; not the ones reached through districts. */
  accountCount: number;
  /** Active companies its own districts and direct grants reach, each once. */
  reachedAccountCount: number;
  createdAt: string;
  modifiedAt: string;
}

export interface SalesOrganizationQuery {
  search?: string;
  active?: boolean;
  types?: SalesOrganizationType[];
  /** Organisations carrying any of these. */
  tags?: string[];
  page?: number;
  /** Defaults to 100, at most 1000. */
  pageSize?: number;
}

export interface SalesOrganizationList extends Omit<
  SalesOrganizationSummary,
  'accountId'
> {
  /** The linked company's name, or a dash. */
  linkedCompany: string;
  /** `salesRepCount`, with the reps' names on hover. */
  salesReps: Tooltip;
  /** `districtCount`, with the granted districts' names on hover. */
  districts: Tooltip;
  /** `accountCount`, with the granted companies' names on hover. */
  companies: Tooltip;
}

export interface SalesOrganizationListFilters {
  types?: string[];
  /** `active` / `inactive` */
  status?: string[];
  tags?: string[];
}

/** A company a sales organisation reaches, directly or through a district. */
export interface SalesOrganizationAccount extends EntityBase {
  name: string;
  externalId?: string;
  vatNumber?: string;
  city?: string;
  country?: string;
  salesDistrictId?: string;
  salesDistrictName?: string;
  access: string;
}

/** Why the organisation's "Can act for" list is empty before it's read. */
export type SalesOrganizationReachEmptyReason = 'inactive' | 'no_grants';

export interface SalesOrganizationAccountQuery {
  search?: string;
  salesDistrictIds?: string[];
  accountIds?: string[];
  page?: number;
  pageSize?: number;
}

/** What the delete dialog offers for one sales organisation. */
export interface SalesOrganizationDeleteCheck {
  /** The API refuses the delete while it has sales reps, whatever its type. */
  blocked: boolean;
  /** Offer Deactivate instead: blocked and still active. */
  canDeactivate: boolean;
  /** Deleting it leaves the merchant without an internal team. */
  lastInternal: boolean;
}
