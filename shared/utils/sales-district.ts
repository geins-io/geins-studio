import type {
  BatchQueryResult,
  PagedResult,
  SalesDistrictHolderRow,
  SalesDistrictHolders,
  SalesDistrictSummary,
  SalesOrganization,
} from '#shared/types';
import { entityEditUrl } from './entities';
import { listParam } from './list-query';

/** Why the API would refuse to delete a district. */
export type SalesDistrictDeleteBlock =
  /** Maintained by the system it came from (e.g. Monitor). */
  | 'read_only'
  /** Companies are placed in it — they have to be moved out first. */
  | 'has_companies'
  /** A rep holds it through a grant that system maintains. */
  | 'read_only_grant';

/**
 * Mirrors the API's delete rule (`DELETE /wholesale/sales-districts/{id}`
 * answers 422 / 409 / 422 for these), so Studio can explain it up front
 * instead of failing. `holders` is only needed once the first two pass: the
 * read-only grant check needs the reps.
 */
export function getDistrictDeleteBlock(
  district: Pick<SalesDistrictSummary, '_id' | 'readOnly' | 'accountCount'>,
  holders?: Pick<SalesDistrictHolders, 'reps'>,
): SalesDistrictDeleteBlock | null {
  if (district.readOnly) return 'read_only';
  if (district.accountCount > 0) return 'has_companies';
  const readOnlyGrant = holders?.reps.some((rep) =>
    rep.districts.some((grant) => grant._id === district._id && grant.readOnly),
  );
  return readOnlyGrant ? 'read_only_grant' : null;
}

/** The organisations granted the district (they have no query filter for it). */
export function organizationsHoldingDistrict(
  organizations: SalesOrganization[],
  districtId: string,
): SalesOrganization[] {
  return organizations.filter((organization) =>
    (organization.districts ?? []).some((grant) => grant._id === districtId),
  );
}

/**
 * The Held by table: organisations first, then reps. A rep has no page of its
 * own, so it links to its organisation's Sales reps tab with the rep open.
 */
export function districtHolderRows(
  holders: SalesDistrictHolders,
): SalesDistrictHolderRow[] {
  return [
    ...holders.organizations.map(
      (organization): SalesDistrictHolderRow => ({
        // An organisation and a rep can share an id.
        _id: `organization-${organization._id}`,
        name: organization.name,
        type: 'sales_organisation',
        salesOrganization: '',
        active: organization.active,
        url: entityEditUrl('sales_organisation', organization._id),
      }),
    ),
    ...holders.reps.map(
      (rep): SalesDistrictHolderRow => ({
        _id: `rep-${rep._id}`,
        name: rep.displayName || rep.apiUsername || rep._id,
        type: 'sales_rep',
        salesOrganization: rep.salesOrganizationName,
        active: rep.active,
        url: `${entityEditUrl('sales_organisation', rep.salesOrganizationId)}?tab=1&rep=${encodeURIComponent(rep._id)}`,
      }),
    ),
  ];
}

/** `monitor` → `Monitor`: the API names the source system by a lowercase id. */
export function formatSalesSource(source: string): string {
  return source ? source.charAt(0).toUpperCase() + source.slice(1) : '';
}

/** Accepts a plain array or a paged/`{ items }` envelope; anything else → []. */
export function toItems<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (
    value &&
    typeof value === 'object' &&
    Array.isArray((value as { items?: unknown }).items)
  ) {
    return (value as { items: T[] }).items;
  }
  return [];
}

/**
 * A wholesale page as `useListQuery` reads it. The wholesale queries have no
 * batch, so `_id` is empty and every page is read afresh. No answer (nothing to
 * query yet) is an empty first page.
 */
export function pagedToBatchResult<T>(
  result: PagedResult<T> | undefined,
): BatchQueryResult<T> {
  return {
    _id: '',
    page: result?.page ?? 1,
    pageSize: result?.pageSize ?? 0,
    totalItemCount: result?.totalCount ?? 0,
    pageCount: result?.totalPages ?? 0,
    items: toItems<T>(result),
  };
}

/** The API's largest page for the wholesale `…/query` endpoints. */
export const MAX_PAGE_SIZE = 1000;

/** Reads page 1, 2, … until the last one and returns every item. */
export async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<PagedResult<T> | undefined>,
): Promise<T[]> {
  const all: T[] = [];
  let page = 1;
  let hasNextPage = true;
  while (hasNextPage) {
    const result = await fetchPage(page);
    const items = toItems<T>(result);
    all.push(...items);
    // An empty page ends it too, so a wrong `hasNextPage` can't loop forever.
    hasNextPage = Boolean(result?.hasNextPage) && items.length > 0;
    page++;
  }
  return all;
}

/** District filter value (and `?district=none`) for companies in no district. */
export const NO_DISTRICT = 'none';

const districtParam = listParam();

/** `?district=` → the District filter's values (ids and/or `none`). */
export function districtFilterFromQuery(raw: unknown): string[] | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' ? districtParam.parse(value) : undefined;
}

/** The District filter's values → `?district=`; `undefined` drops the key. */
export function districtFilterToQuery(values?: string[]): string | undefined {
  return values?.length ? districtParam.serialize(values) : undefined;
}

/** The call that puts a company in `target` (a district id or `NO_DISTRICT`). */
export type DistrictPlacementCall =
  | { kind: 'none' }
  | { kind: 'add' | 'remove'; districtId: string };

/**
 * Placing needs the target district; clearing needs the company's current
 * one, since the API removes a company from a named district.
 */
export function districtPlacementCall(
  currentDistrictId: string | undefined,
  target: string,
): DistrictPlacementCall {
  const current = currentDistrictId || undefined;
  if (target === NO_DISTRICT) {
    return current ? { kind: 'remove', districtId: current } : { kind: 'none' };
  }
  return current === target
    ? { kind: 'none' }
    : { kind: 'add', districtId: target };
}

/** The calls that turn a district's saved companies into the picked ones. */
export interface DistrictCompanyDiff {
  /** Picked, not placed yet — placing moves one out of another district. */
  add: string[];
  /** Placed, no longer picked. Read-only placements are never removed. */
  remove: string[];
}

export function diffDistrictCompanies(
  before: readonly string[],
  after: readonly string[],
  readOnlyIds: readonly string[] = [],
): DistrictCompanyDiff {
  const saved = new Set(before);
  const picked = new Set(after);
  const locked = new Set(readOnlyIds);
  return {
    add: [...picked].filter((id) => !saved.has(id)),
    remove: [...saved].filter((id) => !picked.has(id) && !locked.has(id)),
  };
}

/**
 * The picks after a partial save: what's saved now, plus the changes that
 * failed, so Save retries them. Skipped ones (read-only) are dropped.
 */
export function pickedAfterPartialSave(
  savedIds: readonly string[],
  diff: DistrictCompanyDiff,
  failedIds: readonly string[],
): string[] {
  const failed = new Set(failedIds);
  const saved = new Set(savedIds);
  const removing = new Set(diff.remove.filter((id) => failed.has(id)));
  return [
    ...savedIds.filter((id) => !removing.has(id)),
    ...diff.add.filter((id) => failed.has(id) && !saved.has(id)),
  ];
}

/** The picked companies that saving moves here from another district. */
export function districtCompanyMoves<
  T extends { _id: string; salesDistrictId?: string },
>(picked: readonly T[], districtId: string): T[] {
  return picked.filter(
    (company) =>
      !!company.salesDistrictId && company.salesDistrictId !== districtId,
  );
}
