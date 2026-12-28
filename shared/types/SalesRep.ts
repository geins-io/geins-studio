import type {
  EntityBase,
  ResponseEntity,
  SalesCoverageAccess,
  SalesCoverageGrantedTo,
  SalesGrant,
  StatusBadgeStatus,
  Tooltip,
} from './index';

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

/** A new Sales Portal user, or an existing one with that email (it then keeps its names and password). */
export type SalesRepUserCreate = SalesRepUserBase & Pick<EntityBase, '_id'>;

/**
 * Body of `POST /wholesale/sales-reps`. Needs a Sales Portal user, an API
 * username or both.
 */
export interface SalesRepCreate {
  salesOrganizationId: string;
  user?: SalesRepUserCreate;
  apiUsername?: string;
  active?: boolean;
}

/**
 * Body of `PATCH /wholesale/sales-reps/{id}`. The email can't change, and a
 * Sales Portal user can't be added after create. `apiUsername: ''` removes the
 * Studio user. Sending `active` at all stops the customer sync from
 * reactivating the rep, so it goes only when it changes.
 */
export interface SalesRepUpdate {
  user?: SalesRepUserBase;
  apiUsername?: string;
  active?: boolean;
}

/** What the sales organisation page edits for one rep. */
export interface SalesRepDraft {
  active: boolean;
  /** Has a Sales Portal user, or gets one on create. */
  storefront: boolean;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  /** The Studio user's id; empty for none. */
  apiUsername: string;
  /** The rep's own districts, read-only grants included. Not the organisation's. */
  districtIds: string[];
  /** The rep's own companies, read-only grants included. Not the organisation's. */
  accountIds: string[];
}

/** The part of a draft the rep form edits: everything but the grants. */
export type SalesRepDraftDetails = Omit<
  SalesRepDraft,
  'districtIds' | 'accountIds'
>;

/** A rep on the sales organisation page: saved, or a draft until Save creates it. */
export interface SalesRepEntry {
  /** The rep's id, or a draft key that it keeps after Save creates the rep. */
  key: string;
  /** As last loaded or saved; none for a draft. */
  saved?: SalesRep;
  draft: SalesRepDraft;
  /** Hidden until Save deletes the rep. */
  markedForDeletion?: boolean;
  /**
   * The email of the linked company's person the draft was made from. Create
   * makes their existing user the rep, so they keep their own password.
   */
  personEmail?: string;
}

/** A rep call of the page's Save that failed; the entry keeps its change. */
export interface SalesRepSaveFailure {
  /** The entry's key. */
  key: string;
  /**
   * What wasn't saved: the rep, its removal, or one of its own grant lists (as
   * the list's i18n key), when the rep itself was.
   */
  part: 'rep' | 'removal' | 'district' | 'company';
  error: unknown;
}

/**
 * Body of `POST /wholesale/sales-reps/{id}/invite`: sends the channel's
 * password reset email. Without `language`, the channel's default.
 */
export interface SalesRepInvite {
  channelId: string;
  language?: string;
}

/** A person at the organisation's linked company, offered as a new rep. */
export interface SalesRepPerson {
  /** As the company has it; their storefront login. */
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  /** Their email is already a rep or a draft on the page. */
  taken: boolean;
}

/** A row of Add sales rep's pick list: a company person or a Studio user. */
export interface SalesRepPick {
  key: string;
  /** Empty when only the email is known. */
  name: string;
  email: string;
  /** Already a sales rep: listed, but can't be picked. */
  taken: boolean;
}

export interface SalesRepAccountBase {
  name: string;
  /** Customer number. */
  externalId?: string;
  city?: string;
  country?: string;
  salesDistrictId?: string;
  salesDistrictName?: string;
  /** Across the rep's own grants and its organisation's. */
  access: SalesCoverageAccess;
  grantedTo: SalesCoverageGrantedTo;
}
/**
 * A row of `POST /wholesale/sales-reps/{id}/accounts/query`: an active company
 * the rep can act for, through its organisation's grants or its own.
 */
export type SalesRepAccount = ResponseEntity<SalesRepAccountBase>;

/** Body of `POST /wholesale/sales-reps/{id}/accounts/query`. */
export interface SalesRepAccountQuery {
  /** Name or customer number. */
  search?: string;
  salesDistrictIds?: string[];
  accountIds?: string[];
  page?: number;
  /** At most 1000. */
  pageSize?: number;
}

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

/** A row of the sales organisation's Sales reps table. */
export interface SalesRepRow {
  /** The entry key: the rep's id, or a draft key. */
  key: string;
  /** The id in the rep page's URL: a rep saved in this visit keeps its draft `key`. */
  urlId: string;
  name: string;
  /** "–" when it isn't known (`salesRepEmail`). */
  email: string;
  /** The organisation's districts first, then the rep's own. */
  districts: Tooltip;
  districtCount: number;
  /** Studio and the storefront, or "–". */
  worksIn: string[] | string;
  status: StatusBadgeStatus;
  /** Not saved yet. */
  draft: boolean;
  /** Has a storefront login, or gets one on create. */
  storefront: boolean;
}
