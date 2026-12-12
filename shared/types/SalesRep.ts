import type { ResponseEntity, SalesGrant } from './index';

/** The rep's Sales Portal user; `_id` is its email, which is also its username. */
export interface SalesRepUserBase {
  firstName: string;
  lastName: string;
  phone: string;
}
export type SalesRepUser = ResponseEntity<SalesRepUserBase>;

export interface SalesRepBase {
  salesOrganizationId: string;
  salesOrganizationName: string;
  /** Name to show: the API falls back through user name → API username → email. */
  displayName: string;
  active: boolean;
  apiUsername: string;
  user?: SalesRepUser | null;
  districts: SalesGrant[];
  accounts: SalesGrant[];
}
export type SalesRep = ResponseEntity<SalesRepBase>;

/** Body of `POST /wholesale/sales-reps/query`. */
export interface SalesRepQuery {
  search?: string;
  active?: boolean;
  salesOrganizationIds?: string[];
  /** Reps holding one of these districts directly — not through their organisation. */
  salesDistrictIds?: string[];
  page?: number;
  pageSize?: number;
}
