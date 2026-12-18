import type {
  CustomerCompanySummary,
  SalesGrant,
  SalesOrganizationGrantIds,
  SalesOrganizationReachEmptyReason,
} from '#shared/types';

type GrantCompany = Pick<
  CustomerCompanySummary,
  '_id' | 'salesDistrictId' | 'active'
>;

export function salesGrantIds(grants?: SalesGrant[]): string[] {
  return (grants ?? []).map((grant) => grant._id);
}

function sameIds(a: string[], b: string[]): boolean {
  const set = new Set(a);
  return set.size === new Set(b).size && b.every((id) => set.has(id));
}

/**
 * The lists to `PUT`: each replaces the whole stored list, so only a list
 * whose ids changed goes, order ignored.
 */
export function salesOrganizationGrantSavePlan(
  saved: SalesOrganizationGrantIds,
  draft: SalesOrganizationGrantIds,
): Partial<SalesOrganizationGrantIds> {
  return {
    ...(!sameIds(saved.districtIds, draft.districtIds) && {
      districtIds: [...draft.districtIds],
    }),
    ...(!sameIds(saved.accountIds, draft.accountIds) && {
      accountIds: [...draft.accountIds],
    }),
  };
}

/** What the draft adds to the saved grants; removals don't count. */
export function addedSalesOrganizationGrants(
  saved: SalesOrganizationGrantIds,
  draft: SalesOrganizationGrantIds,
): SalesOrganizationGrantIds {
  return {
    districtIds: draft.districtIds.filter(
      (id) => !saved.districtIds.includes(id),
    ),
    accountIds: draft.accountIds.filter((id) => !saved.accountIds.includes(id)),
  };
}

export function isCoveredCompany(
  company: Pick<CustomerCompanySummary, 'salesDistrictId'> | undefined,
  districtIds: string[],
): boolean {
  return (
    !!company?.salesDistrictId && districtIds.includes(company.salesDistrictId)
  );
}

/**
 * The companies in `accountIds` that `districtIds` already give, and the
 * districts that give them, in the order picked. A company whose row isn't
 * loaded doesn't count.
 */
export function coveredCompanies(
  accountIds: string[],
  districtIds: string[],
  companies: Pick<CustomerCompanySummary, '_id' | 'salesDistrictId'>[],
): SalesOrganizationGrantIds {
  const byId = new Map(companies.map((company) => [company._id, company]));
  const covered = accountIds.filter((id) =>
    isCoveredCompany(byId.get(id), districtIds),
  );
  const covering = new Set(covered.map((id) => byId.get(id)?.salesDistrictId));
  return {
    districtIds: districtIds.filter((id) => covering.has(id)),
    accountIds: covered,
  };
}

/**
 * The companies left once `districtIds` are granted: one a granted district
 * already gives is dropped. A company whose row isn't loaded is kept.
 */
export function dropCoveredCompanies(
  accountIds: string[],
  districtIds: string[],
  companies: Pick<CustomerCompanySummary, '_id' | 'salesDistrictId'>[],
): string[] {
  const dropped = new Set(
    coveredCompanies(accountIds, districtIds, companies).accountIds,
  );
  return accountIds.filter((id) => !dropped.has(id));
}

/**
 * The active companies the grants reach, each once: the ones in the granted
 * districts plus the ones granted directly. Like the API's reach, which
 * leaves out inactive companies, but counted from the loaded rows, so it
 * follows unsaved picks.
 */
export function grantedCompanyCount(
  grants: SalesOrganizationGrantIds,
  companies: GrantCompany[],
): number {
  const direct = new Set(grants.accountIds);
  return companies.filter(
    (company) =>
      company.active &&
      (direct.has(company._id) ||
        isCoveredCompany(company, grants.districtIds)),
  ).length;
}

/** Active companies per district id. */
export function districtCompanyCounts(
  companies: GrantCompany[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const company of companies) {
    if (!company.active || !company.salesDistrictId) continue;
    counts.set(
      company.salesDistrictId,
      (counts.get(company.salesDistrictId) ?? 0) + 1,
    );
  }
  return counts;
}

/**
 * Why the saved organisation acts for no company, when that's known without
 * reading its list: its reps can't act while it's inactive, and no grants
 * reach nothing. Inactive comes first: adding grants alone wouldn't help.
 */
export function salesOrganizationReachEmptyReason({
  active,
  grantCount,
}: {
  active: boolean;
  grantCount: number;
}): SalesOrganizationReachEmptyReason | undefined {
  if (!active) return 'inactive';
  if (grantCount === 0) return 'no_grants';
  return undefined;
}

const ACCESS_KEYS: Record<string, string> = {
  direct: 'sales_organisations.access_direct',
  district: 'sales_organisations.access_district',
  both: 'sales_organisations.access_both',
};

/** The i18n key for how a company is reached; undefined for a value the API adds later. */
export function salesOrganizationAccessKey(access: string): string | undefined {
  return ACCESS_KEYS[access];
}
