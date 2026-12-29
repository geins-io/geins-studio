import type {
  CustomerCompanySummary,
  EntityBase,
  SalesGrant,
  SalesOrganization,
  SalesRep,
} from '#shared/types';
import { salesRepLabel } from './company-sales';

/**
 * The items under every key `keysOf` gives, in input order. An item with no
 * key is left out; one with two is under both.
 */
export function groupByKeys<T>(
  items: readonly T[],
  keysOf: (item: T) => readonly string[],
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    for (const key of new Set(keysOf(item))) {
      const group = groups.get(key);
      if (group) group.push(item);
      else groups.set(key, [item]);
    }
  }
  return groups;
}

/** The reps of each sales organisation. */
export const salesRepsByOrganization = (
  reps: readonly SalesRep[],
): Map<string, SalesRep[]> =>
  groupByKeys(reps, (rep) =>
    rep.salesOrganizationId ? [rep.salesOrganizationId] : [],
  );

/**
 * Who holds each district, by name: organisations first, then reps by
 * `salesRepLabel`, as the district page's Held by table. Direct grants only;
 * one through the rep's organisation doesn't count.
 */
export function holderNamesByDistrict(
  organizations: readonly Pick<SalesOrganization, 'name' | 'districts'>[],
  reps: readonly Pick<
    SalesRep,
    'displayName' | 'salesOrganizationName' | 'districts'
  >[],
): Map<string, string[]> {
  const holders = [
    ...organizations.map(({ name, districts }) => ({ name, districts })),
    ...reps.map((rep) => ({
      name: salesRepLabel(rep),
      districts: rep.districts,
    })),
  ];
  const groups = groupByKeys(holders, ({ districts }) =>
    (districts ?? []).map((grant) => grant._id),
  );
  return new Map(
    [...groups].map(([districtId, held]) => [
      districtId,
      held.map(({ name }) => name),
    ]),
  );
}

/** The companies placed in each district; a company in none is left out. */
export const companiesByDistrict = <
  T extends Pick<CustomerCompanySummary, 'salesDistrictId'>,
>(
  companies: readonly T[],
): Map<string, T[]> =>
  groupByKeys(companies, (company) =>
    company.salesDistrictId ? [company.salesDistrictId] : [],
  );

export const namesById = (
  items: readonly (Pick<EntityBase, '_id'> & { name: string })[],
): Map<string, string> => new Map(items.map((item) => [item._id, item.name]));

/**
 * The names of the granted districts or companies, in grant order. A grant
 * whose name isn't known is left out, so the names then fall short of the
 * API's count — `createTooltip({ count })` shows the count alone for that.
 */
export function grantedNames(
  grants: readonly SalesGrant[] | undefined,
  names: ReadonlyMap<string, string>,
): string[] {
  return (grants ?? []).flatMap((grant) => {
    const name = names.get(grant._id);
    return name === undefined ? [] : [name];
  });
}
