import type {
  CustomerCompany,
  CustomerCompanyListFilters,
  ListFilterOption,
  SalesCoverageRep,
  SalesDistrict,
  SalesDistrictAccount,
  SalesOrganization,
  SalesRep,
} from '#shared/types';
import { listParam } from './list-query';

/** Who sells to a company, split the way the company page shows it. */
export interface CompanySalesReps {
  /** Reps whose own grant names the company: the Sales reps field. */
  direct: string[];
  /** Direct grants the source system maintains: shown, never removed here. */
  locked: string[];
  /** Coverage reps that reach the company through its district instead. */
  throughDistrict: SalesCoverageRep[];
}

/**
 * Direct reps come from each rep's own `accounts`, not from coverage: coverage
 * merges a rep's grants with its organisation's, so a rep reached by its own
 * district and its organisation's direct grant reads `both`/`both` there.
 */
export function splitCompanySalesReps(
  accountId: string,
  reps: Pick<SalesRep, '_id' | 'accounts'>[],
  coverageReps: SalesCoverageRep[],
): CompanySalesReps {
  const direct: string[] = [];
  const locked: string[] = [];
  for (const rep of reps) {
    const grant = rep.accounts?.find((account) => account._id === accountId);
    if (!grant) continue;
    direct.push(rep._id);
    if (grant.readOnly) locked.push(rep._id);
  }
  const throughDistrict = coverageReps.filter(
    (rep) =>
      !direct.includes(rep._id) &&
      (rep.access === 'district' || rep.access === 'both'),
  );
  return { direct, locked, throughDistrict };
}

/** Each company's direct reps, by company id: `splitCompanySalesReps`' `direct`, for a whole list. */
export function directSalesRepsByCompany<T extends Pick<SalesRep, 'accounts'>>(
  reps: readonly T[],
): Map<string, T[]> {
  const byCompany = new Map<string, T[]>();
  for (const rep of reps) {
    for (const { _id } of rep.accounts ?? []) {
      const companyReps = byCompany.get(_id);
      if (companyReps) companyReps.push(rep);
      else byCompany.set(_id, [rep]);
    }
  }
  return byCompany;
}

/** The company's row in the district it's placed in, for its `readOnly`. */
export function findDistrictPlacement(
  districts: Pick<SalesDistrict, '_id' | 'accounts'>[],
  districtId: string | undefined,
  accountId: string,
): SalesDistrictAccount | undefined {
  if (!districtId) return undefined;
  return districts
    .find((district) => district._id === districtId)
    ?.accounts?.find((account) => account._id === accountId);
}

/** A rep with its organisation, so same-named reps of two organisations can be told apart. */
export function salesRepLabel(
  rep: Pick<SalesRep, 'displayName' | 'salesOrganizationName'>,
): string {
  return `${rep.displayName} – ${rep.salesOrganizationName}`;
}

/** The same reps, in any order: whether the Sales reps field has changes to save. */
export function sameSalesReps(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** Sales rep filter options: every rep, by `salesRepLabel`. */
export function salesRepFilterOptions(
  reps: Pick<SalesRep, '_id' | 'displayName' | 'salesOrganizationName'>[],
): ListFilterOption[] {
  return reps
    .map((rep) => ({ value: rep._id, label: salesRepLabel(rep) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Sales organisation filter options: every organisation, by name. */
export function salesOrganizationFilterOptions(
  organizations: Pick<SalesOrganization, '_id' | 'name'>[],
): ListFilterOption[] {
  return organizations
    .map((organization) => ({
      value: organization._id,
      label: organization.name,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Every company id in any of the sets, once. */
export function unionAccountIds(
  sets: Iterable<ReadonlySet<string>>,
): Set<string> {
  const union = new Set<string>();
  for (const set of sets) for (const id of set) union.add(id);
  return union;
}

/**
 * The picked reps or organisations that reach the company, as
 * `matchesListFilters` values: the company matches when one does. A pick whose
 * companies haven't loaded reaches none.
 */
export function reachingSalesFilterValues(
  accountId: string,
  picked: readonly string[] | undefined,
  reach: (id: string) => ReadonlySet<string> | undefined,
): string[] {
  return (picked ?? []).filter((id) => reach(id)?.has(accountId));
}

/** "Sells for us" filter values. */
export const SELLS_FOR_US = { yes: 'yes', no: 'no' } as const;

/**
 * Whether the company is a sales organisation itself (it answers the
 * organisation's id as `salesOrganizationId`), not who sells to it.
 */
export function sellsForUsValue(
  company: Pick<CustomerCompany, 'salesOrganizationId'>,
): (typeof SELLS_FOR_US)[keyof typeof SELLS_FOR_US] {
  return company.salesOrganizationId ? SELLS_FOR_US.yes : SELLS_FOR_US.no;
}

/** A route query value, as vue-router reads it and takes it back. */
type UrlQuery = Record<string, string | null | (string | null)[]>;

/**
 * The companies list's filter URL keys, so other pages can link to a filtered
 * list. Organisation is spelt as in the UI and the route.
 */
export const COMPANY_LIST_FILTER_KEYS = {
  district: 'district',
  salesRep: 'salesRep',
  salesOrganization: 'salesOrganisation',
  sellsForUs: 'sellsForUs',
} as const satisfies Record<keyof CustomerCompanyListFilters, string>;

/** `?key=a,b` → a filter's values; `allowed` restricts them. None → undefined. */
export function companyFilterFromQuery(
  raw: unknown,
  allowed?: readonly string[],
): string[] | undefined {
  const value: unknown = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string'
    ? listParam(allowed).parse(value)
    : undefined;
}

/** A filter's values → `?key=a,b`; `undefined` drops the key. */
export function companyFilterToQuery(values?: string[]): string | undefined {
  return values?.length ? listParam().serialize(values) : undefined;
}

/** The companies list's filters from the URL; unset ones are left out. */
export function companyListFiltersFromQuery(
  query: UrlQuery,
): CustomerCompanyListFilters {
  const keys = COMPANY_LIST_FILTER_KEYS;
  const filters: CustomerCompanyListFilters = {
    district: companyFilterFromQuery(query[keys.district]),
    salesRep: companyFilterFromQuery(query[keys.salesRep]),
    salesOrganization: companyFilterFromQuery(query[keys.salesOrganization]),
    sellsForUs: companyFilterFromQuery(
      query[keys.sellsForUs],
      Object.values(SELLS_FOR_US),
    ),
  };
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== undefined),
  );
}

/**
 * `query` with each filter's key set or dropped and every other key kept, or
 * `undefined` when the URL already says what the filters do.
 */
export function companyListFilterQuery(
  query: UrlQuery,
  filters: CustomerCompanyListFilters,
): UrlQuery | undefined {
  const values: Record<keyof CustomerCompanyListFilters, string | undefined> = {
    district: companyFilterToQuery(filters.district),
    salesRep: companyFilterToQuery(filters.salesRep),
    salesOrganization: companyFilterToQuery(filters.salesOrganization),
    sellsForUs: companyFilterToQuery(filters.sellsForUs),
  };
  const next: UrlQuery = { ...query };
  let changed = false;
  for (const [name, key] of Object.entries(COMPANY_LIST_FILTER_KEYS)) {
    const value: string | undefined = Reflect.get(values, name);
    if (query[key] === value || (value === undefined && !(key in query)))
      continue;
    changed = true;
    if (typeof value === 'string') next[key] = value;
    else Reflect.deleteProperty(next, key);
  }
  return changed ? next : undefined;
}
