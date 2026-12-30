import type {
  ListFilterOption,
  Quotation,
  QuotationBuyerDecision,
  QuotationCustomer,
  QuotationOrderDetails,
  QuotationOrderDetailsForm,
  QuotationOrderDetailsRequest,
  QuotationRevision,
  QuotationSales,
  QuotationStatus,
  QuotationVersionRef,
} from '#shared/types';
import { calendarDayToLocalIso, toCalendarDayIso } from './calendar-day';

/**
 * Statuses the seller edits: only their own draft. Every other status renders
 * the read-only (sent) layout, a buyer's request included: the API refuses
 * PATCH and send on it, and the seller answers it with a new revision instead.
 */
export const EDITABLE_QUOTATION_STATUSES: readonly QuotationStatus[] = [
  'draft',
];

/**
 * Statuses the API lets the seller delete in. A buyer's request isn't one:
 * the seller cancels it instead.
 */
export const DELETABLE_QUOTATION_STATUSES: readonly QuotationStatus[] = [
  'draft',
  'rejected',
  'expired',
  'canceled',
];

/**
 * Whether an external system (e.g. Monitor) owns the quotation. The API then
 * refuses every update, delete, extend and status change, so Studio shows it
 * read-only. A Studio quotation gains the reference once it's exported, so
 * check it on every load.
 */
export function isQuotationExternal(
  quotation: Pick<Quotation, 'externalReference'>,
): boolean {
  return !!quotation.externalReference;
}

/**
 * Whether the seller fills in the order details: only on their own draft. A
 * buyer's request brings its own (shown in Request details), and once the
 * quotation is sent they're locked.
 */
export function canEditOrderDetails(
  quotation: Pick<Quotation, 'status' | 'externalReference' | 'request'>,
): boolean {
  return (
    quotation.status === 'draft' &&
    !quotation.request &&
    !isQuotationExternal(quotation)
  );
}

/**
 * Whether the quotation opens in the editable layout (General + Products).
 */
export function isQuotationEditable(
  quotation: Pick<Quotation, 'status' | 'externalReference'>,
): boolean {
  return (
    EDITABLE_QUOTATION_STATUSES.includes(quotation.status) &&
    !isQuotationExternal(quotation)
  );
}

/**
 * Whether the seller can delete the quotation.
 */
export function isQuotationDeletable(
  quotation: Pick<Quotation, 'status' | 'externalReference'>,
): boolean {
  return (
    DELETABLE_QUOTATION_STATUSES.includes(quotation.status) &&
    !isQuotationExternal(quotation)
  );
}

/** The most characters the API accepts for a free-text owner name */
export const QUOTATION_OWNER_NAME_MAX_LENGTH = 200;

/** The most characters the API accepts for our reference */
export const QUOTATION_OUR_REFERENCE_MAX_LENGTH = 200;

/**
 * Statuses our reference can still change in after the draft. The API takes it
 * in every status but finalized, canceled and requested (which it never
 * updates). A replaced version (`revised`) is history. A draft isn't here: it
 * has the field in its form.
 */
export const OUR_REFERENCE_CHANGEABLE_STATUSES: readonly QuotationStatus[] = [
  'pending',
  'expired',
  'rejected',
  'accepted',
  'confirmed',
];

/**
 * Whether the seller can change our reference on a sent quotation.
 */
export function canChangeOurReference(
  quotation: Pick<
    Quotation,
    '_id' | 'status' | 'externalReference' | 'revisedBy' | 'revisions'
  >,
): boolean {
  return (
    OUR_REFERENCE_CHANGEABLE_STATUSES.includes(quotation.status) &&
    !isQuotationExternal(quotation) &&
    !isReplacedVersion(quotation)
  );
}

/**
 * Whether a `revised` version is a buyer's request answered by an offer: it
 * was never sent, so it has no `validFrom`. Platform's rule, shared with the
 * sales portal. Not "has a request and no revisionOf": a request the Monitor
 * sync priced in place and that was revised later matches that, and it was a
 * real offer.
 */
export function isAnsweredRequest(
  quotation: Pick<QuotationRevision, 'status' | 'validFrom'>,
): boolean {
  return quotation.status === 'revised' && !quotation.validFrom;
}

/**
 * How the version picker labels a version instead of its status, given the
 * chain's live version (`liveRevision`). The request is live until an offer
 * is sent, but it was never sent itself, so it reads "Request", not "Latest".
 * `undefined`: the version reads as its status.
 */
export function versionLabel(
  version: Pick<QuotationRevision, 'quotationId' | 'status' | 'validFrom'>,
  liveId?: string,
): 'request' | 'latest' | 'answered' | undefined {
  if (version.status === 'requested') return 'request';
  if (version.quotationId === liveId) return 'latest';
  if (isAnsweredRequest(version)) return 'answered';
  return undefined;
}

/**
 * Whether the quotation is a revision the seller hasn't sent yet. The list
 * shows it as a link on its live version's row, not as a row of its own.
 */
export function isRevisionDraft(
  quotation: Pick<Quotation, 'status' | 'revisionOf'>,
): boolean {
  return quotation.status === 'draft' && !!quotation.revisionOf;
}

/**
 * Whether the revision draft's buyer is locked. The API refuses to change a
 * stored buyer, but a request sent without one leaves the seller to name it.
 * Pass the stored quotation, not the form: an unsaved pick can still change.
 */
export function isRevisionBuyerLocked(
  quotation: Pick<Quotation, 'status' | 'revisionOf' | 'customer'>,
): boolean {
  return isRevisionDraft(quotation) && !!quotation.customer?._id;
}

/**
 * The chain's open revision draft, when it isn't the quotation itself
 */
export function openRevisionDraft(
  quotation: Pick<Quotation, '_id' | 'revisions'>,
): QuotationRevision | undefined {
  return quotation.revisions?.find(
    (version) =>
      version.status === 'draft' && version.quotationId !== quotation._id,
  );
}

/**
 * The quotations the list shows as rows. A revision draft is its own quotation,
 * and the query can't leave it out, so the draft a listed row links to is
 * dropped here. A draft no row links to (its source was deleted, or the API
 * sent no `revisions`) stays a row, so it never vanishes from the list.
 */
export function withoutLinkedRevisionDrafts<
  T extends Pick<Quotation, '_id' | 'status' | 'revisionOf' | 'revisions'>,
>(quotations: T[]): T[] {
  const linked = new Set(
    quotations.map((quotation) => openRevisionDraft(quotation)?.quotationId),
  );
  return quotations.filter(
    (quotation) => !(isRevisionDraft(quotation) && linked.has(quotation._id)),
  );
}

/**
 * Statuses the seller answers with a new version: Create offer on a request,
 * Revise on an offer the buyer hasn't answered.
 */
export const REVISABLE_QUOTATION_STATUSES: readonly QuotationStatus[] = [
  'requested',
  'pending',
  'expired',
];

/**
 * Whether the seller can make the quotation's next version. The API refuses it
 * on an external quotation.
 */
export function canReviseQuotation(
  quotation: Pick<Quotation, 'status' | 'externalReference'>,
): boolean {
  return (
    REVISABLE_QUOTATION_STATUSES.includes(quotation.status) &&
    !isQuotationExternal(quotation)
  );
}

// The buyer answered the version, or it was canceled: a revision can no longer
// replace it, and sending one answers 409.
const CLOSED_TO_REVISION: readonly QuotationStatus[] = [
  'accepted',
  'confirmed',
  'finalized',
  'rejected',
  'canceled',
];

export interface RevisionSendBlock {
  reason:
    | 'requestCanceled'
    | 'requestWithdrawn'
    | 'versionCanceled'
    | 'versionAnswered';
  /** The version the draft would replace */
  source: QuotationRevision;
}

/**
 * Why a revision draft can't be sent: the version it replaces was answered or
 * canceled in the meantime. A source with no `validFrom` was never sent, so
 * it's the buyer's request, and a rejected request is the buyer withdrawing it.
 */
export function revisionSendBlock(
  quotation: Pick<Quotation, 'status' | 'revisionOf' | 'revisions'>,
): RevisionSendBlock | undefined {
  if (!isRevisionDraft(quotation)) return undefined;
  const source = quotation.revisions?.find(
    (version) => version.quotationId === quotation.revisionOf?.quotationId,
  );
  if (!source || !CLOSED_TO_REVISION.includes(source.status)) return undefined;

  const request = !source.validFrom;
  if (source.status === 'canceled') {
    return { reason: request ? 'requestCanceled' : 'versionCanceled', source };
  }
  return { reason: request ? 'requestWithdrawn' : 'versionAnswered', source };
}

/**
 * The order-detail text fields, with the most characters the API accepts
 */
export const ORDER_DETAILS_MAX_LENGTH = {
  goodsLabel: 500,
  customerOrderNumber: 30,
} as const;

export const ORDER_DETAILS_TEXT_FIELDS = Object.keys(
  ORDER_DETAILS_MAX_LENGTH,
) as (keyof typeof ORDER_DETAILS_MAX_LENGTH)[];

export const ORDER_DETAILS_FIELDS: readonly (keyof QuotationOrderDetailsForm)[] =
  [...ORDER_DETAILS_TEXT_FIELDS, 'desiredDeliveryDate'];

/**
 * Form values for the order details, seeded from what's stored. The delivery
 * date becomes its day's local midnight, so the date picker shows that day.
 */
export function orderDetailsFormValues(
  stored?: QuotationOrderDetails | null,
): QuotationOrderDetailsForm {
  return {
    goodsLabel: stored?.goodsLabel ?? '',
    customerOrderNumber: stored?.customerOrderNumber ?? '',
    desiredDeliveryDate: stored?.desiredDeliveryDate
      ? (calendarDayToLocalIso(stored.desiredDeliveryDate) ?? '')
      : '',
  };
}

/**
 * The `orderDetails` to send: only the fields that are set and differ from
 * what's stored, since the API keeps a field left out. The delivery date goes
 * as a calendar day. `undefined` when nothing changed — the API refuses an
 * empty object.
 */
export function orderDetailsRequest(
  values: Partial<QuotationOrderDetailsForm> | undefined,
  stored?: QuotationOrderDetails | null,
): QuotationOrderDetailsRequest | undefined {
  const request: QuotationOrderDetailsRequest = {};

  for (const field of ORDER_DETAILS_TEXT_FIELDS) {
    const value = values?.[field]?.trim();
    if (value && value !== stored?.[field]?.trim()) request[field] = value;
  }

  const day = values?.desiredDeliveryDate
    ? toCalendarDayIso(values.desiredDeliveryDate)
    : undefined;
  const storedDay = stored?.desiredDeliveryDate
    ? toCalendarDayIso(stored.desiredDeliveryDate)
    : undefined;
  if (day && day !== storedDay) request.desiredDeliveryDate = day;

  return Object.keys(request).length ? request : undefined;
}

/**
 * Whether and when the buyer accepted or rejected the quotation, from the
 * customer snapshot. Both dates stay null until the buyer acts; should both
 * ever be set, the later one is the decision that stands.
 */
export function quotationBuyerDecision(
  customer?: Pick<QuotationCustomer, 'approvedAt' | 'rejectedAt'> | null,
): QuotationBuyerDecision | null {
  const approvedAt = customer?.approvedAt;
  const rejectedAt = customer?.rejectedAt;
  if (
    rejectedAt &&
    (!approvedAt || Date.parse(rejectedAt) > Date.parse(approvedAt))
  ) {
    return { decision: 'rejected', at: rejectedAt };
  }
  if (approvedAt) return { decision: 'accepted', at: approvedAt };
  return null;
}

/**
 * The chain's live version: the newest one that isn't a draft. The API stores
 * new messages on it, and the version picker reads "Latest" on it once an
 * offer was sent (`versionLabel`).
 */
export function liveRevision(
  quotation: Pick<Quotation, 'revisions'>,
): QuotationRevision | undefined {
  return quotation.revisions?.find((version) => version.status !== 'draft');
}

/**
 * Whether a later version replaced the quotation. It stays as history: the
 * chain's one thread is read and written on the live version instead.
 */
export function isReplacedVersion(
  quotation: Pick<Quotation, '_id' | 'status' | 'revisedBy' | 'revisions'>,
): boolean {
  if (quotation.status === 'draft') return false;
  if (quotation.status === 'revised' || quotation.revisedBy) return true;
  const live = liveRevision(quotation);
  return !!live && live.quotationId !== quotation._id;
}

/**
 * The version that replaces the quotation: the chain's live version, or the
 * one that revised it when the response lists no chain.
 */
export function replacingVersion(
  quotation: Pick<Quotation, '_id' | 'status' | 'revisedBy' | 'revisions'>,
): QuotationVersionRef | undefined {
  if (!isReplacedVersion(quotation)) return undefined;
  const live = liveRevision(quotation);
  if (live && live.quotationId !== quotation._id) return live;
  return quotation.revisedBy ?? undefined;
}

/**
 * The revision as the quotation number's two-digit suffix: 3 → "03"
 */
export function revisionSuffix(revision: number): string {
  return String(revision).padStart(2, '0');
}

/**
 * Each version's revision by its quotation number. A message names only the
 * number it was written on, and the API sends the revision so no client has
 * to parse it out of the number.
 */
export function revisionsByNumber(
  quotation: Pick<Quotation, 'quotationNumber' | 'revision' | 'revisions'>,
): Record<string, number> {
  const revisions: Record<string, number> = {};
  if (quotation.revision !== undefined) {
    revisions[quotation.quotationNumber] = quotation.revision;
  }
  for (const version of quotation.revisions ?? []) {
    revisions[version.quotationNumber] = version.revision;
  }
  return revisions;
}

export type QuotationSalesField = 'organization' | 'rep' | 'district';

/**
 * One sales field as saved at the sale. `none` is an attributed quotation
 * whose company was in no district; `notRecorded` is everything else without
 * a value: no rep attributed (a buyer's own request saves only the district),
 * or made before attribution was kept.
 */
export type QuotationSalesEntry =
  | { state: 'recorded'; id: string; name: string }
  | { state: 'none' }
  | { state: 'notRecorded' };

export function quotationSalesEntry(
  sales: QuotationSales | null | undefined,
  field: QuotationSalesField,
): QuotationSalesEntry {
  const id = sales?.[`${field}Id`];
  if (id) return { state: 'recorded', id, name: sales[`${field}Name`] || id };
  if (field === 'district' && sales) return { state: 'none' };
  return { state: 'notRecorded' };
}

/** The filter value of a quotation with nothing recorded in a sales field. */
export const SALES_NOT_RECORDED = '__not_recorded__';

/**
 * A quotation's value in a sales filter: the saved id, else
 * `SALES_NOT_RECORDED`. A district recorded as none counts as not recorded.
 */
export function quotationSalesFilterValue(
  sales: QuotationSales | null | undefined,
  field: QuotationSalesField,
): string {
  const entry = quotationSalesEntry(sales, field);
  return entry.state === 'recorded' ? entry.id : SALES_NOT_RECORDED;
}

/**
 * A sales filter's options: each value found on the quotations, by id with
 * the name first seen, sorted by name, then the not-recorded option.
 */
export function quotationSalesFilterOptions(
  quotations: readonly Pick<Quotation, 'sales'>[],
  field: QuotationSalesField,
  notRecordedLabel: string,
): ListFilterOption[] {
  const names = new Map<string, string>();
  for (const { sales } of quotations) {
    const entry = quotationSalesEntry(sales, field);
    if (entry.state === 'recorded' && !names.has(entry.id))
      names.set(entry.id, entry.name);
  }
  const options = [...names]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return [...options, { value: SALES_NOT_RECORDED, label: notRecordedLabel }];
}
