import type {
  SalesCoverageRep,
  SalesDistrict,
  SalesDistrictAccount,
  SalesRep,
} from '#shared/types';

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
  return `${rep.displayName} · ${rep.salesOrganizationName}`;
}

/** The same reps, in any order: whether the Sales reps field has changes to save. */
export function sameSalesReps(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}
