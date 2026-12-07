import type {
  SalesDistrictHolders,
  SalesDistrictSummary,
  SalesOrganization,
} from '#shared/types';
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
