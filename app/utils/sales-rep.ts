import * as z from 'zod';
import type {
  CompanyBuyer,
  EntityBase,
  PlainDataItem,
  SalesCoverageGrantedTo,
  SalesDistrictSummary,
  SalesGrant,
  SalesRep,
  SalesRepCreate,
  SalesRepDraft,
  SalesRepDraftDetails,
  SalesRepEntry,
  SalesRepPerson,
  SalesRepPick,
  SalesRepUpdate,
  User,
} from '#shared/types';

/** The ids of a grant list; anything but an array counts as none. */
const grantIds = (grants: SalesGrant[] | undefined): string[] =>
  Array.isArray(grants) ? grants.map((grant) => grant._id) : [];

/** The read-only grants of a list, by id, with the system each comes from. */
const readOnlyGrants = (grants: SalesGrant[] | undefined) =>
  new Map(
    (Array.isArray(grants) ? grants : [])
      .filter((grant) => grant.readOnly)
      .map((grant) => [grant._id, grant.source]),
  );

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
    districtIds: [],
    accountIds: [],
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
    districtIds: grantIds(rep.districts),
    accountIds: grantIds(rep.accounts),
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

/**
 * The list a replace-all PUT sends: the draft's ids, plus every read-only
 * grant the rep has saved (the API answers 422 without them), each once.
 */
export function salesRepGrantList(
  saved: SalesGrant[] | undefined,
  ids: string[],
): string[] {
  const list = [...new Set(ids)];
  for (const id of readOnlyGrants(saved).keys()) {
    if (!list.includes(id)) list.push(id);
  }
  return list;
}

const sameIds = (a: string[], b: string[]) => {
  const other = new Set(b);
  return new Set(a).size === other.size && a.every((id) => other.has(id));
};

/** The rep's own grant lists to replace; one left out is unchanged. */
export interface SalesRepGrantUpdate {
  districtIds?: string[];
  accountIds?: string[];
}

/**
 * The replace-all PUTs Save sends after the rep's create or PATCH, or `null`
 * when there are none: a list only when it changed (a new rep's only when it
 * has any, since create takes no grants), each keeping the read-only grants.
 */
export function salesRepGrantUpdate(
  saved: SalesRep | undefined,
  draft: SalesRepDraft,
): SalesRepGrantUpdate | null {
  const update: SalesRepGrantUpdate = {};
  const districtIds = salesRepGrantList(saved?.districts, draft.districtIds);
  if (!sameIds(districtIds, grantIds(saved?.districts))) {
    update.districtIds = districtIds;
  }
  const accountIds = salesRepGrantList(saved?.accounts, draft.accountIds);
  if (!sameIds(accountIds, grantIds(saved?.accounts))) {
    update.accountIds = accountIds;
  }
  return Object.keys(update).length ? update : null;
}

/** Whether Save has anything to send for the entry. */
export function isSalesRepEntryDirty(entry: SalesRepEntry): boolean {
  if (!entry.saved) return true;
  if (entry.markedForDeletion) return true;
  return (
    salesRepUpdateBody(entry.saved, entry.draft) !== null ||
    salesRepGrantUpdate(entry.saved, entry.draft) !== null
  );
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

/** A draft nobody filled in or gave a grant: Back drops it again. */
export function isEmptySalesRepDraft(draft: SalesRepDraft): boolean {
  return (
    [
      draft.firstName,
      draft.lastName,
      draft.email,
      draft.phone,
      draft.apiUsername,
    ].every((value) => !value.trim()) &&
    !draft.districtIds.length &&
    !draft.accountIds.length
  );
}

/** The API refuses a rep with neither a storefront login nor a Studio user. */
export function salesRepHasLogin(
  draft: Pick<SalesRepDraft, 'storefront' | 'apiUsername'>,
): boolean {
  return draft.storefront || !!draft.apiUsername.trim();
}

/**
 * The rep's name as edited, or `''`: the storefront login's, else the Studio
 * user's (`studioUserName`). `displayName` is the API's answer to the same
 * question, so it counts until another Studio user is picked.
 */
export function salesRepDraftName(
  { saved, draft }: Pick<SalesRepEntry, 'saved' | 'draft'>,
  studioUserName: string,
): string {
  const samePick = draft.apiUsername === (saved?.apiUsername ?? '');
  return (
    (draft.storefront && fullName(draft)) ||
    (samePick && saved?.displayName) ||
    studioUserName ||
    saved?.displayName ||
    ''
  );
}

/**
 * The rep's email as edited, or `''`: the storefront login's, else its Studio
 * user's when that's in the list.
 */
export function salesRepEmail(
  draft: Pick<SalesRepDraft, 'storefront' | 'email' | 'apiUsername'>,
  studioUsers: User[],
): string {
  const email = draft.storefront ? draft.email.trim() : '';
  if (email || !draft.apiUsername) return email;
  const user = studioUsers.find((u) => u._id === draft.apiUsername);
  return user?.email?.trim() ?? '';
}

export type SalesRepDraftIssue =
  | { path: 'firstName' | 'lastName'; code: 'required' }
  | { path: 'email'; code: 'required' | 'invalid' | 'taken' }
  | { path: 'logins'; code: 'none' };

/**
 * What keeps a draft from saving. Names count only with a storefront login
 * (they live on its user), the email only on a new rep (it can't change after
 * create), and every rep needs a login. `takenEmails`: other reps' storefront
 * logins, lowercase; the API answers 409 to a create with one of them.
 */
export function salesRepDraftIssues(
  draft: SalesRepDraftDetails,
  { isNew, takenEmails }: { isNew: boolean; takenEmails?: Set<string> },
): SalesRepDraftIssue[] {
  const issues: SalesRepDraftIssue[] = [];
  if (draft.storefront) {
    if (!draft.firstName.trim()) {
      issues.push({ path: 'firstName', code: 'required' });
    }
    if (!draft.lastName.trim()) {
      issues.push({ path: 'lastName', code: 'required' });
    }
    if (isNew) {
      const email = draft.email.trim();
      if (!email) issues.push({ path: 'email', code: 'required' });
      else if (!z.email().safeParse(email).success) {
        issues.push({ path: 'email', code: 'invalid' });
      } else if (takenEmails?.has(email.toLowerCase())) {
        issues.push({ path: 'email', code: 'taken' });
      }
    }
  }
  if (!salesRepHasLogin(draft)) issues.push({ path: 'logins', code: 'none' });
  return issues;
}

const grantHolder = (
  organization: boolean,
  salesRep: boolean,
): SalesCoverageGrantedTo | undefined => {
  if (organization) return salesRep ? 'both' : 'organization';
  return salesRep ? 'salesRep' : undefined;
};

/** A district on the rep's Districts card. */
export interface SalesRepDistrictRow extends Pick<EntityBase, '_id'> {
  name: string;
  /** Companies placed in it, active and inactive. */
  accountCount: number;
  /** The organisation holds it: checked here, changed on its Companies tab. */
  fromOrganization: boolean;
  checked: boolean;
  /** Who holds it: the organisation, the rep (its draft counts) or both. */
  grantedTo?: SalesCoverageGrantedTo;
  /** A read-only rep grant: checked, and only its source system changes it. */
  locked: boolean;
  /** The system a locked grant comes from. */
  source: string;
}

/**
 * Every district, as the rep's Districts card shows it: checked when the
 * organisation holds it, the rep's draft has it, or the rep has it read-only.
 */
export function salesRepDistrictRows(
  districts: Pick<SalesDistrictSummary, '_id' | 'name' | 'accountCount'>[],
  organizationGrants: SalesGrant[] | undefined,
  savedGrants: SalesGrant[] | undefined,
  draftIds: string[],
): SalesRepDistrictRow[] {
  const fromOrganization = new Set(grantIds(organizationGrants));
  const readOnly = readOnlyGrants(savedGrants);
  const own = new Set(draftIds);
  return districts.map((district) => {
    const grantedTo = grantHolder(
      fromOrganization.has(district._id),
      own.has(district._id) || readOnly.has(district._id),
    );
    return {
      _id: district._id,
      name: district.name,
      accountCount: district.accountCount,
      fromOrganization: fromOrganization.has(district._id),
      checked: !!grantedTo,
      grantedTo,
      locked: readOnly.has(district._id),
      source: readOnly.get(district._id) ?? '',
    };
  });
}

/** A company on the rep's Companies card. */
export interface SalesRepCompanyRow extends Pick<EntityBase, '_id'> {
  /** The organisation holds it: no remove here. */
  fromOrganization: boolean;
  /** Who holds it: the organisation, the rep (its draft counts) or both. */
  grantedTo?: SalesCoverageGrantedTo;
  /** A read-only rep grant: no remove, only its source system changes it. */
  locked: boolean;
  /** The system a locked grant comes from. */
  source: string;
}

/**
 * The rep's Companies card: the organisation's companies first, then the
 * rep's own (draft and read-only), each once.
 */
export function salesRepCompanyRows(
  organizationGrants: SalesGrant[] | undefined,
  savedGrants: SalesGrant[] | undefined,
  draftIds: string[],
): SalesRepCompanyRow[] {
  const organizationIds = [...new Set(grantIds(organizationGrants))];
  const fromOrganization = new Set(organizationIds);
  const readOnly = readOnlyGrants(savedGrants);
  const ownIds = new Set(salesRepGrantList(savedGrants, draftIds));
  return [...new Set([...organizationIds, ...ownIds])].map((id) => ({
    _id: id,
    fromOrganization: fromOrganization.has(id),
    grantedTo: grantHolder(fromOrganization.has(id), ownIds.has(id)),
    locked: readOnly.has(id),
    source: readOnly.get(id) ?? '',
  }));
}

/**
 * The Studio users that already are a rep: in another organisation
 * (`takenElsewhere`) or among `entries`, drafts included. A rep marked for
 * deletion frees its user: Save deletes it first.
 */
export function salesRepTakenStudioUsers(
  takenElsewhere: Set<string>,
  entries: SalesRepEntry[],
): Set<string> {
  const taken = new Set(takenElsewhere);
  for (const entry of entries) {
    if (!entry.markedForDeletion && entry.draft.apiUsername) {
      taken.add(entry.draft.apiUsername);
    }
  }
  return taken;
}

/** Name and email, so two users with the same name can be told apart. */
const studioUserLabel = (user: User) =>
  [...new Set([fullName(user), user.email?.trim()])]
    .filter(Boolean)
    .join(' – ');

/**
 * The Studio picker's options for one rep: the personal users, those another
 * rep has disabled with `takenNote`. The rep's own saved user is always
 * listed, even an API user or one gone from the list, or the next save would
 * drop it — and never as taken, unless another entry's draft has it now.
 */
export function salesRepStudioOptions(
  users: User[],
  takenElsewhere: Set<string>,
  entry: SalesRepEntry,
  entries: SalesRepEntry[],
  takenNote: string,
): PlainDataItem[] {
  const taken = salesRepTakenStudioUsers(
    takenElsewhere,
    entries.filter((other) => other.key !== entry.key),
  );
  const saved = entry.saved?.apiUsername ?? '';
  const own = saved && !taken.has(saved) ? saved : '';
  const options: PlainDataItem[] = users
    .filter((user) => user._id === own || user.apiUserType !== 'api')
    .map((user) => ({
      label: studioUserLabel(user),
      value: user._id,
      ...(taken.has(user._id) && { disabled: true, note: takenNote }),
    }));
  if (own && !options.some((option) => option.value === own)) {
    options.push({ label: own, value: own });
  }
  return options;
}

/**
 * The storefront logins the page's reps and drafts already use, lowercase. A
 * rep marked for deletion frees its own: Save deletes it before it creates.
 */
export function salesRepTakenEmails(entries: SalesRepEntry[]): Set<string> {
  const taken = new Set<string>();
  for (const entry of entries) {
    if (entry.markedForDeletion || !entry.draft.storefront) continue;
    const email = entry.draft.email.trim().toLowerCase();
    if (email) taken.add(email);
  }
  return taken;
}

/**
 * The linked company's people that Add sales rep offers: each buyer with an
 * email, once (a buyer's `_id` is their email), marked `taken` when a rep or a
 * draft here already has it.
 */
export function salesRepPeople(
  buyers: CompanyBuyer[],
  taken: Set<string>,
): SalesRepPerson[] {
  const seen = new Set<string>();
  const people: SalesRepPerson[] = [];
  for (const buyer of buyers) {
    const email = (buyer.email?.trim() || buyer._id || '').trim();
    const key = email.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    people.push({
      email,
      firstName: buyer.firstName?.trim() ?? '',
      lastName: buyer.lastName?.trim() ?? '',
      phone: buyer.phone?.trim() ?? '',
      taken: taken.has(key),
    });
  }
  return people;
}

/** The linked company's people as pick list rows, keyed by lowercase email. */
export function salesRepPersonPicks(people: SalesRepPerson[]): SalesRepPick[] {
  return people.map((person) => ({
    key: person.email.toLowerCase(),
    name: fullName(person),
    email: person.email,
    taken: person.taken,
  }));
}

/**
 * The Studio users Add sales rep offers, as pick list rows keyed by id:
 * personal users only, marked `taken` when a rep has them
 * (`salesRepTakenStudioUsers`).
 */
export function salesRepStudioPicks(
  users: User[],
  taken: Set<string>,
): SalesRepPick[] {
  return users
    .filter((user) => user.apiUserType !== 'api')
    .map((user) => ({
      key: user._id,
      name: fullName(user),
      email: user.email?.trim() ?? '',
      taken: taken.has(user._id),
    }));
}

/**
 * A person from the linked company as a new rep's draft. Create links their
 * existing user, so they keep their login and password: storefront on, no
 * Studio user. Their own details go along, so create sends nothing new.
 */
export function salesRepDraftFromPerson(
  person: SalesRepPerson,
): Partial<SalesRepDraft> {
  return {
    storefront: true,
    email: person.email,
    firstName: person.firstName,
    lastName: person.lastName,
    phone: person.phone,
  };
}

/** A Studio user as a new rep's draft: works in Studio only, nothing typed. */
export function salesRepDraftFromStudioUser(
  apiUsername: string,
): Partial<SalesRepDraft> {
  return { storefront: false, apiUsername };
}

type SalesRepPersonDetails = Pick<
  SalesRepDraft,
  'firstName' | 'lastName' | 'email' | 'phone'
>;

const studioUserDetails = (user: User): SalesRepPersonDetails => ({
  firstName: user.firstName?.trim() ?? '',
  lastName: user.lastName?.trim() ?? '',
  email: user.email?.trim() ?? '',
  phone: user.phoneNumber?.trim() ?? '',
});

/**
 * The storefront details with the picked Studio user's filled in where nothing
 * is typed. A field that still holds what `filledFrom`, the user picked before,
 * gave it counts as not typed.
 */
export function salesRepDetailsFromStudioUser(
  current: SalesRepPersonDetails,
  user: User,
  filledFrom?: User,
): SalesRepPersonDetails {
  const next = studioUserDetails(user);
  const before = filledFrom && studioUserDetails(filledFrom);
  const fill = (key: keyof SalesRepPersonDetails) => {
    const value = current[key].trim();
    return !value || value === before?.[key] ? next[key] : current[key];
  };
  return {
    firstName: fill('firstName'),
    lastName: fill('lastName'),
    email: fill('email'),
    phone: fill('phone'),
  };
}

/**
 * Why a saved rep can't get an invite: the API answers 422 to an inactive rep
 * or organisation. `activation_unsaved`: switched on, but not saved yet.
 */
export type SalesRepInviteBlock =
  | 'inactive'
  | 'activation_unsaved'
  | 'organization_inactive';

/**
 * What keeps a saved rep from getting an invite, or `null`. A rep switched
 * off on screen can't get one either: an invite to someone being switched off
 * makes no sense.
 */
export function salesRepInviteBlock(
  saved: SalesRep,
  draft: SalesRepDraft,
  organizationActive: boolean,
): SalesRepInviteBlock | null {
  if (!draft.active) return 'inactive';
  if (!saved.active) return 'activation_unsaved';
  if (!organizationActive) return 'organization_inactive';
  return null;
}

/**
 * The created reps that still need an invite to set a password: entries that
 * were drafts before a Save (`draftKeys`; a draft keeps its key once created)
 * and are now active reps with a storefront user. A rep switched back
 * on keeps their password, so only creates count. Someone from the linked
 * company keeps their own too, unless their draft's email was changed.
 */
export function salesRepsToInvite(
  entries: SalesRepEntry[],
  draftKeys: Set<string>,
): SalesRepEntry[] {
  return entries.filter((entry) => {
    if (!draftKeys.has(entry.key)) return false;
    if (!entry.saved?.user || !entry.saved.active) return false;
    const person = entry.personEmail?.trim().toLowerCase();
    return !person || person !== entry.saved.user._id.trim().toLowerCase();
  });
}

/** Why a rep's "Can act for" list is empty. */
export type SalesRepReachEmptyReason =
  | 'unsaved'
  | 'rep_inactive'
  | 'organization_inactive'
  | 'no_grants';

/**
 * Why the rep, as last saved, can act for no company: it isn't saved yet, it
 * or its organisation is inactive (the API answers none for either), or
 * neither holds a district or company.
 */
export function salesRepReachEmptyReason(
  saved: Pick<SalesRep, 'active'> | undefined,
  organizationActive: boolean,
): SalesRepReachEmptyReason {
  if (!saved) return 'unsaved';
  if (!saved.active) return 'rep_inactive';
  if (!organizationActive) return 'organization_inactive';
  return 'no_grants';
}

const GRANTED_TO_LABEL_KEYS: Record<SalesCoverageGrantedTo, string> = {
  salesRep: 'sales_rep',
  organization: 'sales_organisations.granted_to_organization',
  both: 'sales_organisations.granted_to_both',
};

const grantedToLabelKeys = new Map(Object.entries(GRANTED_TO_LABEL_KEYS));

/** The i18n key for who holds the grant; none for a value the API adds later. */
export function salesGrantedToLabelKey(grantedTo: string): string | undefined {
  return grantedToLabelKeys.get(grantedTo);
}

/** Who holds the grant, "–" for nobody; a value the API adds later shows raw. */
export function salesGrantedToLabel(
  grantedTo: string | undefined,
  t: (key: string) => string,
): string {
  if (!grantedTo) return '–';
  const key = salesGrantedToLabelKey(grantedTo);
  return key ? t(key) : grantedTo;
}
