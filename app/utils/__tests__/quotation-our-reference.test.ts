// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { QuotationOwner } from '#shared/types';
import {
  quotationOurReferenceRequest,
  quotationOurReferenceText,
} from '../quotation-our-reference';

// A linked reference has its user's id as _id; a free-text one has only a name
const reference = (_id: string, name: string): QuotationOwner => ({
  _id,
  _type: 'ourReference',
  name,
  firstName: '',
  lastName: '',
  phone: '',
});

const linked = reference('lisa@acme.se', 'Lisa Ek');
const nameless = reference('erik@partner.no', '');
const freeText = reference('', 'Maja Holm');

// What goes over the wire: JSON drops an undefined field
const sent = (...args: Parameters<typeof quotationOurReferenceRequest>) =>
  JSON.parse(JSON.stringify(quotationOurReferenceRequest(...args)));

describe('quotationOurReferenceText', () => {
  it('shows the name of a linked or free-text reference', () => {
    expect(quotationOurReferenceText(linked)).toBe('Lisa Ek');
    expect(quotationOurReferenceText(freeText)).toBe('Maja Holm');
  });

  it('shows the id of a linked user without a name', () => {
    expect(quotationOurReferenceText(nameless)).toBe('erik@partner.no');
  });

  it('is empty with none stored', () => {
    expect(quotationOurReferenceText(null)).toBe('');
    expect(quotationOurReferenceText(undefined)).toBe('');
    expect(quotationOurReferenceText(reference('', ''))).toBe('');
  });
});

describe('quotationOurReferenceRequest', () => {
  it('leaves an untouched reference out, so a linked one stays linked', () => {
    expect(sent('Lisa Ek', linked)).toEqual({});
    expect(sent('erik@partner.no', nameless)).toEqual({});
    expect(sent(' Maja Holm ', freeText)).toEqual({});
  });

  it('leaves it out when nothing is stored or filled in', () => {
    expect(sent('')).toEqual({});
    expect(sent('  ', null)).toEqual({});
    expect(sent(undefined)).toEqual({});
  });

  it('sends a new or changed name, trimmed', () => {
    expect(sent(' Linda Ek ')).toEqual({ ourReferenceName: 'Linda Ek' });
    expect(sent('Linda Ek', freeText)).toEqual({
      ourReferenceName: 'Linda Ek',
    });
    expect(sent('Linda Ek', linked)).toEqual({ ourReferenceName: 'Linda Ek' });
  });

  it('sends an empty name to clear a stored reference', () => {
    expect(sent('', freeText)).toEqual({ ourReferenceName: '' });
    expect(sent('  ', linked)).toEqual({ ourReferenceName: '' });
    expect(sent(undefined, nameless)).toEqual({ ourReferenceName: '' });
  });
});
