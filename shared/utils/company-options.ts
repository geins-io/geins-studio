import type {
  CustomerCompanyOption,
  CustomerCompanyOptionsFilter,
  CustomerCompanySummary,
  EntityBaseWithName,
} from '#shared/types';

/** The query rows as picker options, each sales organisation named. */
export function companyOptionsFrom(
  companies: CustomerCompanySummary[],
  organizations: Pick<EntityBaseWithName, '_id' | 'name'>[],
): CustomerCompanyOption[] {
  const names = new Map(organizations.map((org) => [org._id, org.name]));
  return companies.map((company) => {
    const salesOrganizationName = company.salesOrganizationId
      ? names.get(company.salesOrganizationId)
      : undefined;
    return salesOrganizationName
      ? { ...company, salesOrganizationName }
      : company;
  });
}

/** Name or customer number, like the API's `search`. A blank term matches all. */
export function matchesCompanySearch(
  company: Pick<CustomerCompanySummary, 'name' | 'externalId'>,
  term?: string,
): boolean {
  const needle = term?.trim().toLowerCase();
  if (!needle) return true;
  return [company.name, company.externalId].some((text) =>
    (text ?? '').toLowerCase().includes(needle),
  );
}

/** The API filter applied to rows already loaded, so a picker can narrow without a reload. */
export function filterCompanyOptions<
  T extends Pick<
    CustomerCompanySummary,
    'name' | 'externalId' | 'salesDistrictId'
  >,
>(options: T[], filter: CustomerCompanyOptionsFilter = {}): T[] {
  return options.filter(
    (option) =>
      (!filter.inNoSalesDistrict || !option.salesDistrictId) &&
      matchesCompanySearch(option, filter.search),
  );
}

/** "{customer number} · {district}", the district falling back to its id, then to `noDistrict`. */
export function companyOptionMeta(
  company: Pick<
    CustomerCompanySummary,
    'externalId' | 'salesDistrictId' | 'salesDistrictName'
  >,
  noDistrict: string,
): string {
  const district =
    company.salesDistrictName || company.salesDistrictId || noDistrict;
  return [company.externalId, district].filter(Boolean).join(' · ');
}

/**
 * The organisation a company is, by name; `fallback` when its name isn't
 * known (the organisations didn't load). Undefined for any other company.
 */
export function companyOptionMarking(
  company: Pick<
    CustomerCompanyOption,
    'salesOrganizationId' | 'salesOrganizationName'
  >,
  fallback: string,
): string | undefined {
  if (!company.salesOrganizationId) return undefined;
  return company.salesOrganizationName || fallback;
}
