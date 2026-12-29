// @vitest-environment node
import { describe, it, expect } from 'vitest';
import type { AddressUpdate } from '#shared/types';
import {
  addressesForUpdate,
  NEW_ADDRESS_ID,
  removeCompanyAddress,
  upsertCompanyAddress,
} from '../company-address';

const addresses: AddressUpdate[] = [
  { _id: 'b', addressType: 'billingandshipping', city: 'Oslo' },
  { _id: 's1', addressType: 'shipping', city: 'Bergen' },
  { _id: 's2', addressType: 'shipping', city: 'Trondheim' },
  { _id: 's3', addressType: 'shipping', city: 'Stavanger' },
];

describe('upsertCompanyAddress', () => {
  it('changes only the edited address and keeps every type', () => {
    const result = upsertCompanyAddress(addresses, {
      _id: 's2',
      addressType: 'shipping',
      city: 'Tromsø',
    });

    expect(result).toEqual([
      addresses[0],
      addresses[1],
      { _id: 's2', addressType: 'shipping', city: 'Tromsø' },
      addresses[3],
    ]);
  });

  it('adds a new address without retyping a billingandshipping one', () => {
    const added = { addressType: 'shipping' as const, city: 'Bodø' };
    const result = upsertCompanyAddress(addresses, added);

    expect(result).toEqual([...addresses, added]);
  });

  it('replaces an unsaved address of the same type', () => {
    const first = upsertCompanyAddress(addresses, {
      addressType: 'shipping',
      city: 'Bodø',
    });
    const result = upsertCompanyAddress(first, {
      addressType: 'shipping',
      city: 'Narvik',
    });

    expect(result).toEqual([
      ...addresses,
      { addressType: 'shipping', city: 'Narvik' },
    ]);
  });
});

describe('addressesForUpdate', () => {
  const saved = JSON.stringify(addresses);

  it('leaves addresses out when none changed', () => {
    expect(addressesForUpdate([...addresses], saved)).toBeUndefined();
  });

  it('sends every address with its type when one changed', () => {
    const edited = upsertCompanyAddress(addresses, {
      _id: 's3',
      addressType: 'shipping',
      city: 'Tromsø',
    });

    expect(addressesForUpdate(edited, saved)).toEqual(edited);
    expect(edited.map((address) => address.addressType)).toEqual([
      'billingandshipping',
      'shipping',
      'shipping',
      'shipping',
    ]);
  });

  it('leaves addresses out for a company loaded without any', () => {
    expect(addressesForUpdate(undefined, undefined)).toBeUndefined();
  });
});

describe('removeCompanyAddress', () => {
  it('removes only the address with that id', () => {
    expect(removeCompanyAddress(addresses, 's1')).toEqual([
      addresses[0],
      addresses[2],
      addresses[3],
    ]);
  });

  it('removes only the unsaved shipping address for the new id', () => {
    const withDraft = [
      ...addresses,
      { addressType: 'shipping' as const, city: 'Bodø' },
    ];

    expect(removeCompanyAddress(withDraft, NEW_ADDRESS_ID)).toEqual(addresses);
  });
});
