import type {
  EntityBaseWithName,
  QuotationOwner,
  QuotationUpdate,
  SalesCoverageRep,
  SalesRep,
} from '#shared/types';

/** The owner fields of a create or update request; at most one is set. */
export type QuotationOwnerRequest = Pick<
  QuotationUpdate,
  'ownerId' | 'ownerName'
>;

/** An owner suggestion: `_id` is what `ownerId` takes. */
export interface QuotationOwnerOption extends EntityBaseWithName {
  /** A sales rep's organisation, shown beside its name. */
  organizationName?: string;
}

/**
 * What `ownerId` takes for a sales rep: its API username, else its Sales
 * Portal user's email. Neither means it can't be named as owner.
 */
export function salesRepOwnerId(
  rep: Pick<SalesRep, 'apiUsername' | 'user'>,
): string | undefined {
  return rep.apiUsername || rep.user?._id || undefined;
}

/**
 * The sales reps who reach the company now (its coverage: active reps of
 * active organisations, through a district or a grant) as owner suggestions.
 * Coverage answers no owner id, so each rep is matched to its full record in
 * `reps`; one missing there, inactive, or without an owner id is left out.
 */
export function quotationRepOwnerOptions(
  coverage: readonly SalesCoverageRep[],
  reps: readonly SalesRep[],
): QuotationOwnerOption[] {
  const repsById = new Map(reps.map((rep) => [rep._id, rep]));
  const options = new Map<string, QuotationOwnerOption>();
  for (const covered of coverage) {
    const rep = repsById.get(covered._id);
    const ownerId = rep?.active ? salesRepOwnerId(rep) : undefined;
    if (!ownerId || options.has(ownerId)) continue;
    options.set(ownerId, {
      _id: ownerId,
      name: covered.displayName || rep?.displayName || ownerId,
      organizationName: covered.salesOrganizationName || undefined,
    });
  }
  return [...options.values()];
}

/**
 * The owner suggestions: the company's sales reps, plus a saved linked owner
 * who isn't one of them (the API takes any user on the account, and a rep may
 * no longer reach the company). Left out, that owner's name would resolve as
 * free text and unlink the owner on save.
 */
export function quotationOwnerOptions(
  reps: QuotationOwnerOption[],
  saved?: QuotationOwner | null,
): QuotationOwnerOption[] {
  if (!saved?._id || reps.some((rep) => rep._id === saved._id)) return reps;
  return [...reps, { _id: saved._id, name: saved.name }];
}

/**
 * The saved owner as the field shows it: a listed user's current name, else
 * the snapshot's name.
 */
export function quotationOwnerText(
  saved: QuotationOwner | null | undefined,
  options: readonly EntityBaseWithName[],
): string {
  if (!saved) return '';
  const listed = saved._id
    ? options.find((option) => option._id === saved._id)
    : undefined;
  return listed?.name ?? saved.name ?? '';
}

/** The request fields that keep the saved owner as it is. */
export function savedQuotationOwnerRequest(
  saved?: QuotationOwner | null,
): QuotationOwnerRequest {
  return saved?._id
    ? { ownerId: saved._id, ownerName: undefined }
    : { ownerId: undefined, ownerName: saved?.name || undefined };
}

/**
 * The request fields for the owner field's text. A suggestion picked by hand
 * wins while the text still shows it. Text still showing the saved owner keeps
 * it, so a user or free-text name that shares it can't take over. Otherwise an
 * exact suggestion name is that user, and other text is a free-text name.
 * Blank sends neither: the API can't remove an owner.
 */
export function quotationOwnerRequest(
  text: string | null | undefined,
  options: readonly EntityBaseWithName[],
  saved?: QuotationOwner | null,
  picked?: EntityBaseWithName | null,
): QuotationOwnerRequest {
  const value = text?.trim() ?? '';
  if (picked && value === picked.name.trim()) {
    return { ownerId: picked._id, ownerName: undefined };
  }
  if (value === quotationOwnerText(saved, options).trim()) {
    return savedQuotationOwnerRequest(saved);
  }
  if (!value) return { ownerId: undefined, ownerName: undefined };
  const user = findEntityByName(value, options);
  return user
    ? { ownerId: user._id, ownerName: undefined }
    : { ownerId: undefined, ownerName: value };
}
