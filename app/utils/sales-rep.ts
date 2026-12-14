import type {
  SalesRep,
  SalesRepCreate,
  SalesRepDraft,
  SalesRepEntry,
  SalesRepUpdate,
} from '#shared/types';

/** A new rep's draft: active, no login yet unless `start` gives one. */
export function emptySalesRepDraft(
  start: Partial<SalesRepDraft> = {},
): SalesRepDraft {
  return {
    active: true,
    storefront: false,
    email: '',
    firstName: '',
    lastName: '',
    phone: '',
    apiUsername: '',
    ...start,
  };
}

/** The draft a saved rep starts from. The Sales Portal user's `_id` is its email. */
export function salesRepDraftFrom(rep: SalesRep): SalesRepDraft {
  const user = rep.user ?? undefined;
  return {
    active: rep.active,
    storefront: !!user,
    email: user?._id ?? '',
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    phone: user?.phone ?? '',
    apiUsername: rep.apiUsername ?? '',
  };
}

/**
 * The POST body. The Sales Portal user goes only with the storefront login, the
 * API username only when picked, and `active` only when off (the API default is
 * on).
 */
export function salesRepCreateBody(
  draft: SalesRepDraft,
  salesOrganizationId: string,
): SalesRepCreate {
  const apiUsername = draft.apiUsername.trim();
  return {
    salesOrganizationId,
    ...(draft.storefront && {
      user: {
        _id: draft.email.trim(),
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        phone: draft.phone.trim(),
      },
    }),
    ...(apiUsername && { apiUsername }),
    ...(!draft.active && { active: false }),
  };
}

/**
 * The PATCH body, or `null` when nothing changed. Names and phone go only for
 * a rep with a Sales Portal user (they live on it); `apiUsername: ''` removes
 * the Studio user; `active` goes only when it changed.
 */
export function salesRepUpdateBody(
  saved: SalesRep,
  draft: SalesRepDraft,
): SalesRepUpdate | null {
  const before = salesRepDraftFrom(saved);
  const body: SalesRepUpdate = {};
  if (saved.user) {
    const user = {
      firstName: draft.firstName.trim(),
      lastName: draft.lastName.trim(),
      phone: draft.phone.trim(),
    };
    const changed =
      user.firstName !== before.firstName.trim() ||
      user.lastName !== before.lastName.trim() ||
      user.phone !== before.phone.trim();
    if (changed) body.user = user;
  }
  const apiUsername = draft.apiUsername.trim();
  if (apiUsername !== before.apiUsername.trim()) body.apiUsername = apiUsername;
  if (draft.active !== before.active) body.active = draft.active;
  return Object.keys(body).length ? body : null;
}

/** Whether Save has anything to send for the entry. */
export function isSalesRepEntryDirty(entry: SalesRepEntry): boolean {
  if (!entry.saved) return true;
  if (entry.markedForDeletion) return true;
  return salesRepUpdateBody(entry.saved, entry.draft) !== null;
}

export interface SalesRepSavePlan {
  deletes: SalesRepEntry[];
  creates: SalesRepEntry[];
  updates: SalesRepEntry[];
}

/** What Save sends, in table order: deletes, creates (drafts) and updates (changed reps). */
export function salesRepSavePlan(entries: SalesRepEntry[]): SalesRepSavePlan {
  const plan: SalesRepSavePlan = { deletes: [], creates: [], updates: [] };
  for (const entry of entries) {
    if (!entry.saved) plan.creates.push(entry);
    else if (entry.markedForDeletion) plan.deletes.push(entry);
    else if (isSalesRepEntryDirty(entry)) plan.updates.push(entry);
  }
  return plan;
}
