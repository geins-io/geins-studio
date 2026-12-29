import type { QuotationOwner, QuotationUpdate } from '#shared/types';

/** The our-reference field of a create or update request. */
export type QuotationOurReferenceRequest = Pick<
  QuotationUpdate,
  'ourReferenceName'
>;

/**
 * The saved reference as Studio shows it. A linked user can have no name; the
 * id is shown then.
 */
export function quotationOurReferenceText(
  saved?: Pick<QuotationOwner, '_id' | 'name'> | null,
): string {
  return saved?.name?.trim() || saved?._id || '';
}

/**
 * The request field for the reference's text: nothing while it still shows
 * what's saved, since sending the name would turn a linked reference into free
 * text. Emptying a saved one sends `''`, which clears it.
 */
export function quotationOurReferenceRequest(
  text: string | null | undefined,
  saved?: Pick<QuotationOwner, '_id' | 'name'> | null,
): QuotationOurReferenceRequest {
  const value = text?.trim() ?? '';
  return {
    ourReferenceName:
      value === quotationOurReferenceText(saved) ? undefined : value,
  };
}
