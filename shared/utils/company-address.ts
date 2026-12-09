import type { AddressUpdate } from '#shared/types';

// A company can hold any number of addresses, and `PATCH` with `addresses`
// replaces the whole list, so these change one address and keep the rest as is.

/** Id the address panel gives a shipping address that isn't saved yet. */
export const NEW_ADDRESS_ID = 'new';

/**
 * Merges a saved address into the list by `_id`. An address without one is
 * new: it replaces an unsaved address of its type, if any.
 */
export const upsertCompanyAddress = (
  addresses: AddressUpdate[],
  address: AddressUpdate,
): AddressUpdate[] =>
  address._id
    ? addresses.map((current) =>
        current._id === address._id ? { ...current, ...address } : current,
      )
    : [
        ...addresses.filter(
          (current) =>
            current._id || current.addressType !== address.addressType,
        ),
        address,
      ];

/**
 * The `addresses` for a company update: the whole list when it differs from
 * the saved one (`savedJson`, its `JSON.stringify`), otherwise `undefined` —
 * which drops the key from the body, so the API leaves the addresses alone.
 */
export const addressesForUpdate = (
  addresses: AddressUpdate[] | undefined,
  savedJson: string | undefined,
): AddressUpdate[] | undefined =>
  JSON.stringify(addresses) === savedJson ? undefined : addresses;

/** Removes one address by `_id`, or the unsaved shipping address for `NEW_ADDRESS_ID`. */
export const removeCompanyAddress = (
  addresses: AddressUpdate[],
  id: string,
): AddressUpdate[] =>
  addresses.filter((address) =>
    id === NEW_ADDRESS_ID
      ? address._id || address.addressType !== 'shipping'
      : address._id !== id,
  );
