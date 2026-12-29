import type {
  CreateEntity,
  UpdateEntity,
  ResponseEntity,
  ApiOptions,
  Price,
  BatchQueryFiltered,
  SelectorCondition,
  BatchQueryResult,
  EntitySnapshot,
  Address,
} from './index';

// =============================================================================
// Enums & Primitive Types
// =============================================================================

/**
 * Status values for quotations.
 * `requestDraft` is a buyer request still being written — Studio never lists it.
 * `requested` is a submitted buyer request, the seller's turn.
 * `revised` is terminal: a later version of the quotation was sent in its place.
 */
export type QuotationStatus =
  | 'requestDraft'
  | 'requested'
  | 'draft'
  | 'pending'
  | 'expired'
  | 'rejected'
  | 'accepted'
  | 'confirmed'
  | 'finalized'
  | 'canceled'
  | 'revised';

/**
 * Communication message type
 */
export type QuotationMessageType = 'internal' | 'toCustomer' | 'fromCustomer';

export type QuotationActionKnown =
  | 'send'
  | 'accept'
  | 'reject'
  | 'confirm'
  | 'finalize'
  | 'cancel'
  | 'copy'
  | 'extend';

export type QuotationAction = QuotationActionKnown | (string & {});

// =============================================================================
// Response Sub-Types (returned by the API)
// =============================================================================

/**
 * Company (wholesale account) snapshot
 */
export interface QuotationCompany extends EntitySnapshot {
  name: string;
  vatNumber: string;
}

/**
 * Owner snapshot: a linked user (`_id` is the username) or a free-text name
 * (`_id` is `''`, only `name` is set). No owner has both empty.
 */
export interface QuotationOwner extends EntitySnapshot {
  name: string;
  firstName: string;
  lastName: string;
  phone: string;
}

/**
 * Customer (buyer) snapshot
 */
export interface QuotationCustomer extends EntitySnapshot {
  firstName: string;
  lastName: string;
  phone: string;
  approvedAt?: string | null;
  rejectedAt?: string | null;
}

/**
 * The buyer's accept/reject decision and when they made it
 */
export interface QuotationBuyerDecision {
  decision: 'accepted' | 'rejected';
  at: string;
}

/**
 * What the buyer sent with their request (response). Missing on quotations
 * the seller started.
 */
export interface QuotationRequest {
  comment?: string | null;
  requestedValidTo?: string | null;
  desiredDeliveryDate?: string | null;
  customerReference?: string | null;
  customerOrderNumber?: string | null;
  goodsLabel?: string | null;
  /** When the request reached the seller. A revision keeps its source's. */
  releasedAt?: string | null;
}

/**
 * Another version in the quotation's revision chain (response)
 */
export interface QuotationVersionRef {
  quotationId: string;
  quotationNumber: string;
}

/**
 * One version in the quotation's revision chain, as listed in `revisions` (response)
 */
export interface QuotationRevision extends QuotationVersionRef {
  revision: number;
  status: QuotationStatus;
  /** When the version was sent; null on a draft and on the buyer's request */
  validFrom?: string | null;
  validTo?: string | null;
}

/**
 * Details that go onto the order on finalize (response)
 */
export interface QuotationOrderDetails {
  desiredDeliveryDate?: string | null;
  goodsLabel?: string | null;
  customerOrderNumber?: string | null;
  customerReference?: string | null;
}

/**
 * Order details to set (request). A field left out keeps its stored value; a
 * stored value can't be cleared, only replaced. The API refuses an empty object.
 */
export interface QuotationOrderDetailsRequest {
  /** A calendar day at UTC midnight, `YYYY-MM-DDT00:00:00Z` */
  desiredDeliveryDate?: string;
  goodsLabel?: string;
  customerOrderNumber?: string;
  customerReference?: string;
}

/**
 * Order details as form values: `''` for a field with no value
 */
export interface QuotationOrderDetailsForm {
  goodsLabel: string;
  customerOrderNumber: string;
  desiredDeliveryDate: string;
}

/**
 * Link to the quote in an external system that owns the quotation, e.g. Monitor (response)
 */
export interface QuotationExternalReference {
  system: string;
  id: string;
  number?: string | null;
  orderNumber?: string | null;
  status?: string | null;
  syncedAt?: string | null;
  version: number;
}

/**
 * Who the sale is attributed to (response), saved when the quotation was made:
 * names are as they were then. An empty rep (and organisation) means no rep is
 * attributed; an empty district means the company was in none. Absent with
 * neither, and on quotations from before attribution was kept.
 */
export interface QuotationSales {
  organizationId?: string;
  organizationName?: string;
  repId?: string;
  repName?: string;
  districtId?: string;
  districtName?: string;
}

/**
 * Valid payment method (response)
 */
export interface QuotationValidPaymentMethod {
  paymentId: number;
  name: string;
}

/**
 * Valid shipping method (response)
 */
export interface QuotationValidShippingMethod {
  shippingId: number;
  name: string;
  shippingFee: number;
}

/**
 * Communication message (response)
 */
export interface QuotationMessageTag {
  key: string;
  value: string;
}

export interface QuotationMessage {
  _id: string;
  _type: string;
  type: QuotationMessageType;
  authorId: string;
  authorName: string;
  message: string;
  timestamp: string;
  answerRef?: string | null;
  tags?: QuotationMessageTag[] | null;
  /** The version it was written on: a chain's thread spans every version */
  quotationNumber?: string;
}

/**
 * Request body for creating a quotation communication message.
 * POST /quotation/{quotationId}/message
 */
export interface QuotationMessageCreate {
  type: QuotationMessageType;
  authorId: string;
  authorName: string;
  message: string;
  answerRef?: string;
}

/**
 * Request body for updating a quotation communication message.
 * PATCH /quotation/message/{messageId}
 */
export interface QuotationMessageUpdate {
  type?: QuotationMessageType;
  message?: string;
  answerRef?: string;
}

/**
 * Quotation changelog entry
 */
export interface QuotationChangelog {
  change: string;
  author: string;
  timestamp: string;
}

/**
 * Quotation totals and summary
 */
export interface QuotationTotal {
  subtotal: number;
  discount: number;
  shipping: number;
  margin: number;
  vat: number;
  grandTotalExVat: number;
  grandTotalIncVat: number;
  suggestedShippingFee?: number;
}

// =============================================================================
// Preview Types
// =============================================================================

/**
 * Discount configuration for a quotation (used in create, update, and preview requests).
 */
export interface QuotationDiscountRequest {
  type: 'fixedAmount' | 'percent';
  value: number;
}

/**
 * Request body for the preview endpoint — calculates totals without persisting.
 */
export interface QuotationPreviewRequest {
  companyId?: string | null;
  buyerId?: string | null;
  suggestedShippingFee?: number | null;
  discount?: QuotationDiscountRequest | null;
  items?: QuotationItemCreate[] | null;
}

/**
 * Response from the preview endpoint.
 * Items are enriched with calculated ordPrice, listPrice, and unitPrice.
 */
export interface QuotationPreviewResponse {
  items?: QuotationItem[];
  total: QuotationTotal;
}

// =============================================================================
// Status Transition Request
// =============================================================================

/**
 * Request body for quotation status transitions (send, accept, reject, etc.)
 */
export interface StatusTransitionRequest {
  authorId: string;
  authorName: string;
  message?: {
    type: QuotationMessageType;
    message: string;
  };
}

/**
 * Request body for the extend transition (POST /quotation/{id}/extend).
 * Same as StatusTransitionRequest with a required validTo date.
 */
export interface ExtendTransitionRequest extends StatusTransitionRequest {
  validTo: string;
}

// =============================================================================
// Request Sub-Types (sent to the API)
// =============================================================================

/**
 * Valid payment method request
 */
export interface QuotationValidPaymentMethodRequest {
  paymentId: string;
}

/**
 * Valid shipping method request
 */
export interface QuotationValidShippingMethodRequest {
  shippingId: string;
  shippingFee?: number;
}

/**
 * Quotation settings (controls workflow behavior).
 */
export interface QuotationSettings {
  requireConfirmation?: boolean;
}

// =============================================================================
// Quotation Base / Create / Update / Response
// =============================================================================

/**
 * Base Quotation type — shared properties between create, update, and response.
 */
export interface QuotationBase {
  name: string;
  channelId: string;
  marketId: string;
  validFrom?: string;
  validTo?: string | null;
  createdAt?: string;
  modifiedAt?: string;
  suggestedShippingFee?: number;
}

/**
 * Create request type matching the POST /quotation API schema.
 */
export interface QuotationCreate extends CreateEntity<QuotationBase> {
  companyId?: string;
  /** A user as owner. Never sent with `ownerName`; sending one clears the other. */
  ownerId?: string;
  /** A free-text owner name, 1–200 characters. Never sent with `ownerId`. */
  ownerName?: string;
  /** The seller's own reference person as free text, at most 200 characters */
  ourReferenceName?: string;
  customerId?: string;
  terms?: string;
  billingAddressId?: string;
  shippingAddressId?: string;
  validPaymentMethods?: QuotationValidPaymentMethodRequest[];
  validShippingMethods?: QuotationValidShippingMethodRequest[];
  items?: QuotationItemCreate[];
  discount?: QuotationDiscountRequest | null;
  settings?: QuotationSettings;
  orderDetails?: QuotationOrderDetailsRequest;
}

/**
 * Update type for existing quotations
 */
export interface QuotationUpdate extends UpdateEntity<QuotationBase> {
  companyId?: string;
  /** A user as owner. Never sent with `ownerName`; sending one clears the other. */
  ownerId?: string;
  /** A free-text owner name, 1–200 characters. Never sent with `ownerId`. */
  ownerName?: string;
  /**
   * The seller's own reference person as free text, at most 200 characters.
   * `''` clears it. Leave it out when unchanged: it replaces a linked reference.
   */
  ourReferenceName?: string;
  customerId?: string;
  billingAddressId?: string;
  shippingAddressId?: string;
  terms?: string;
  validPaymentMethods?: QuotationValidPaymentMethodRequest[];
  validShippingMethods?: QuotationValidShippingMethodRequest[];
  items?: QuotationItemCreate[];
  discount?: QuotationDiscountRequest | null;
  settings?: QuotationSettings;
  orderDetails?: QuotationOrderDetailsRequest;
}

/**
 * Response type from API
 */
export interface Quotation extends ResponseEntity<QuotationBase> {
  quotationNumber: string;
  currency: string;
  status: QuotationStatus;
  billingAddress: Address | null;
  shippingAddress: Address | null;
  total: QuotationTotal;
  orderId?: string;
  company?: QuotationCompany;
  owner?: QuotationOwner;
  /**
   * The seller's own reference person, with the owner's members: linked (`_id`
   * set, `name` can be empty) or free text. Null when none is stored; it never
   * falls back to the owner.
   */
  ourReference?: QuotationOwner | null;
  customer?: QuotationCustomer;
  validPaymentMethods?: QuotationValidPaymentMethod[];
  validShippingMethods?: QuotationValidShippingMethod[];
  terms?: string;
  communication?: QuotationMessage[];
  changelog?: QuotationChangelog[];
  items?: QuotationItem[];
  discount?: QuotationDiscountRequest;
  settings?: QuotationSettings;
  request?: QuotationRequest;
  orderDetails?: QuotationOrderDetails;
  externalReference?: QuotationExternalReference;
  sales?: QuotationSales | null;
  orderPublicId?: string | null;
  /** The last part of the quotation number. A copy takes the next one too. */
  revision?: number;
  revisionOf?: QuotationVersionRef | null;
  revisedBy?: QuotationVersionRef | null;
  /** Every version in the chain, newest first, the open draft included */
  revisions?: QuotationRevision[] | null;
}

/**
 * List view type with computed display fields
 */
export interface QuotationList extends Omit<
  Quotation,
  'items' | 'communication' | 'changelog' | 'company' | 'owner' | 'ourReference'
> {
  company: string;
  products: string;
  sum: Price;
  expirationDate: string;
  dateCreated: string;
  dateModified: string;
  dateSent: string;
  channel: string;
  owner: string;
  ourReference: string;
  buyer: string;
  requireConfirmation: string;
  /** The revision number as shown, e.g. "v 03" */
  version: string;
  /** The chain's open revision draft, linked from the version cell */
  revisionDraft?: QuotationRevision;
}

// =============================================================================
// Quotation Product Row (table display type)
// =============================================================================

/**
 * Row type for the quotation products table.
 * Maps quotation items + product data into a flat row for display.
 */
export interface QuotationProductRow {
  product: string;
  skuId: string;
  quantity: number;
  price: Price;
  priceListPrice: Price;
  quotationPrice: Price;
  rowTotal: Price;
  // Internal fields for rendering (not displayed as columns):
  image: string;
  articleNumber: string;
  _id: string;
}

// =============================================================================
// Quotation Item Base / Create / Update / Response
// =============================================================================

/**
 * Base type for quotation items (response shape)
 */
export interface QuotationItemBase {
  name: string;
  articleNumber: string;
  skuId: string;
  skuName: string;
  primaryImage: string;
  quantity: number;
  ordPrice: number;
  ordPriceIncVat: number;
  listPrice: number;
  listPriceIncVat: number;
  unitPrice?: number;
  unitPriceIncVat?: number;
  rowTotal: number;
  rowTotalIncVat: number;
}

/**
 * Item create request — different shape from response, matches POST API schema
 */
export interface QuotationItemCreate {
  skuId: string;
  quantity: number;
  unitPrice?: number;
}

export type QuotationItemUpdate = UpdateEntity<QuotationItemBase>;
export type QuotationItem = ResponseEntity<QuotationItemBase>;

// =============================================================================
// Field Filtering & API Options
// =============================================================================

/**
 * Field filter options for API queries
 */
export type QuotationFieldsFilter =
  | 'default'
  | 'all'
  | 'company'
  | 'owner'
  | 'customer'
  | 'items'
  | 'changelog'
  | 'communication'
  | 'terms'
  | 'validShipping'
  | 'validPayment'
  | 'revisions';

/**
 * API options type with field filtering
 */
export type QuotationApiOptions = ApiOptions<QuotationFieldsFilter>;

// =============================================================================
// Batch Query Types
// =============================================================================

/**
 * Quotation selection query for batch operations
 */
export interface QuotationSelectionQuery {
  condition?: SelectorCondition;
  quotationIds?: string[];
  quotationNumbers?: string[];
  names?: string[];
  currencies?: string[];
  marketIds?: string[];
  channelIds?: string[];
  companyIds?: number[];
  companyNames?: string[];
  ownerIds?: number[];
  ownerNames?: string[];
  customerNames?: string[];
  customerEmails?: string[];
  statuses?: QuotationStatus[];
  validFrom?: string;
  validTo?: string;
  hasExternalReference?: boolean;
  externalSystems?: string[];
}

/**
 * Batch query type for quotations
 */
export type QuotationBatchQuery = BatchQueryFiltered<QuotationSelectionQuery>;

/**
 * Batch query result type for quotations
 */
export type QuotationBatchQueryResult = BatchQueryResult<Quotation>;
