import type { ResponseEntity, SalesOrganizationType } from './index';

/** How grants reach the account: the account itself, its district, or both. */
export type SalesCoverageAccess = 'direct' | 'district' | 'both';

/** Who holds the grants that reach the account: the rep, its organisation, or both. */
export type SalesCoverageGrantedTo = 'salesRep' | 'organization' | 'both';

export interface SalesCoverageOrganizationBase {
  name: string;
  type: SalesOrganizationType;
  access: SalesCoverageAccess;
}
export type SalesCoverageOrganization =
  ResponseEntity<SalesCoverageOrganizationBase>;

export interface SalesCoverageRepBase {
  displayName: string;
  salesOrganizationId: string;
  salesOrganizationName: string;
  /** Across the rep's own grants and its organisation's. */
  access: SalesCoverageAccess;
  grantedTo: SalesCoverageGrantedTo;
}
export type SalesCoverageRep = ResponseEntity<SalesCoverageRepBase>;

/**
 * `GET /wholesale/account/{id}/sales-coverage`: who sells to a company. Active
 * organisations and reps only, so both lists are empty for an inactive company.
 */
export interface SalesCoverage {
  salesOrganizations: SalesCoverageOrganization[];
  salesReps: SalesCoverageRep[];
}
