import type {
  CreateEntity,
  EntityBase,
  UpdateEntity,
  ResponseEntity,
  SalesOrganization,
  SalesRep,
  Tooltip,
} from './index';

/**
 * Where a district or placement came from. `readOnly` ones are maintained by
 * that system (e.g. Monitor): no rename, no delete, no moving companies.
 */
export interface SalesDistrictOrigin {
  source: string;
  readOnly: boolean;
}

export interface SalesDistrictBase {
  name: string;
}
export type SalesDistrictCreate = CreateEntity<SalesDistrictBase>;
export type SalesDistrictUpdate = UpdateEntity<SalesDistrictBase>;

export type SalesDistrictAccount = ResponseEntity<SalesDistrictOrigin>;

export interface SalesDistrict
  extends ResponseEntity<SalesDistrictBase>, SalesDistrictOrigin {
  /** The district's id in the system it was imported from. Empty when none. */
  externalId: string;
  accounts: SalesDistrictAccount[];
}

/** List row from `POST /wholesale/sales-districts/query`. */
export interface SalesDistrictSummary extends Omit<SalesDistrict, 'accounts'> {
  /** Companies placed in the district, active and inactive. */
  accountCount: number;
}

/** A row of the districts list. */
export interface SalesDistrictList extends SalesDistrictSummary {
  /** `accountCount`, with the placed companies' names on hover. */
  companies: Tooltip;
  /** The reps granted the district directly, as `Name · Organisation` on hover. */
  salesReps: Tooltip;
}

export interface SalesDistrictPlacedAccountBase extends SalesDistrictOrigin {
  name: string;
  /** Customer number. Empty when none. */
  externalId: string;
  active: boolean;
}
/** A company placed in a district, from `…/{id}/accounts/query`. */
export type SalesDistrictPlacedAccount =
  ResponseEntity<SalesDistrictPlacedAccountBase>;

/** Body of `POST /wholesale/sales-districts/query`. */
export interface SalesDistrictQuery {
  search?: string;
  sources?: string[];
  page?: number;
  pageSize?: number;
}

/** Body of `POST /wholesale/sales-districts/{id}/accounts/query`. */
export interface SalesDistrictAccountQuery {
  search?: string;
  page?: number;
  pageSize?: number;
}

/** Who holds a district: organisations through their grants, reps directly. */
export interface SalesDistrictHolders {
  organizations: SalesOrganization[];
  reps: SalesRep[];
}

/** A row of the district page's Held by table. */
export interface SalesDistrictHolderRow extends Pick<EntityBase, '_id'> {
  name: string;
  /** The holder's entity key, for its label. */
  type: 'sales_organisation' | 'sales_rep';
  /** The rep's organisation; empty for an organisation. */
  salesOrganization: string;
  active: boolean;
  /** Where the holding is changed: the organisation's page, or the rep on it. */
  url: string;
}
