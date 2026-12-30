/**
 * Composable for customer API operations, supporting both reactive and imperative usage
 */
import * as z from 'zod';
import type { CustomerVatValidation } from '#shared/types';
import { useToast } from '@/components/ui/toast/use-toast';

/**
 * Single source of truth for the address validation shape, shared between the
 * company edit page form and the address edit panel. Company, email and names
 * are optional (the API saves a blank company as the account's name) — keep
 * this in sync with the (optional) labels in the template.
 */
const buildAddressSchema = (t: (key: string) => string) =>
  z.object({
    email: z.string().optional(),
    phone: z.string().optional(),
    company: z.string().optional(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    addressLine1: z.string().min(1, { message: t('form.field_required') }),
    addressLine2: z.string().optional(),
    zip: z.string().min(1, { message: t('form.field_required') }),
    city: z.string().min(1, { message: t('form.field_required') }),
    region: z.string().optional(),
    country: z.string().min(1, { message: t('form.field_required') }),
  });

/**
 * For an address another system maintains (`readOnly`). Its locked fields are
 * left out: the user can't fill in one that system left empty.
 */
const buildLockedAddressSchema = (t: (key: string) => string) =>
  buildAddressSchema(t).omit({
    company: true,
    addressLine1: true,
    addressLine2: true,
    zip: true,
    city: true,
    region: true,
    country: true,
  });

interface UseCustomerCompaniesReturnType {
  deleteCompany: (id?: string, entityKey?: string) => Promise<boolean>;
  extractCompanyGroupsFromTags: (tags: string[]) => string[];
  convertCompanyGroupsToTags: (companyGroups: string[]) => string[];
  hasValidatedVat: Readonly<Ref<boolean>>;
  vatValid: Readonly<Ref<boolean>>;
  vatInvalid: Readonly<Ref<boolean>>;
  vatValidating: Readonly<Ref<boolean>>;
  vatNumberValidated: Readonly<Ref<string>>;
  vatValidation: Readonly<Ref<CustomerVatValidation | undefined>>;
  vatValidationSummary: Ref<DataItem[]>;
  validateVatNumber: (vatNumber: string) => Promise<void>;
  getAddresses: (
    billing: AddressUpdate,
    shipping?: AddressUpdate,
  ) => AddressUpdate[];
  addressSchema: ReturnType<typeof buildAddressSchema>;
  lockedAddressSchema: ReturnType<typeof buildLockedAddressSchema>;
}

/**
 * Composable for customer API operations, supporting both reactive and imperative usage.
 *
 * Provides comprehensive utilities for customer operations including company management,
 * VAT validation, address handling, and tag/group conversions.
 *
 * @returns {UseCustomerCompaniesReturnType} - An object containing customer utilities and state
 * @property {function} deleteCompany - Deletes a customer company with confirmation
 * @property {function} extractCompanyGroupsFromTags - Extracts company groups from tag array
 * @property {function} convertCompanyGroupsToTags - Converts company groups to tag format
 * @property {Readonly<Ref<boolean>>} hasValidatedVat - Whether VAT validation has been performed
 * @property {Readonly<Ref<boolean>>} vatValid - Whether the VAT number is valid
 * @property {Readonly<Ref<boolean>>} vatInvalid - Whether VIES answered that the VAT number isn't valid (false while checking and after a failed check)
 * @property {Readonly<Ref<boolean>>} vatValidating - Whether VAT validation is in progress
 * @property {Readonly<Ref<string>>} vatNumberValidated - The last validated VAT number
 * @property {Readonly<Ref>} vatValidation - VAT validation result data
 * @property {Ref<DataItem[]>} vatValidationSummary - Summary of VAT validation data
 * @property {function} validateVatNumber - Validates a VAT number against VEIS
 * @property {function} getAddresses - Builds a new company's addresses (create only: an update would drop the company's other addresses)
 * @property {ZodObject} addressSchema - Validation for an address the user can edit
 * @property {ZodObject} lockedAddressSchema - Validation for a `readOnly` address: only the fields that stay editable
 */
export const useCustomerCompanies = (): UseCustomerCompaniesReturnType => {
  const { toast } = useToast();
  const { t } = useI18n();
  const { geinsLogError, geinsLogInfo } = useGeinsLog(
    'composables/useCustomerCompanies.ts',
  );

  const { customerApi } = useGeinsRepository();

  // =====================================================================================
  // COMPANY MANAGEMENT
  // =====================================================================================
  const deleteCompany = async (
    id?: string,
    entityKey?: string,
  ): Promise<boolean> => {
    try {
      if (!id) {
        throw new Error('ID is required for deletion');
      }
      await customerApi.company.delete(id);
      toast({
        title: t('entity_deleted', { entityKey }),
        variant: 'positive',
      });
      return true;
    } catch (error) {
      geinsLogError('deleteCompany :::', getErrorMessage(error));
      return false;
    }
  };

  // =====================================================================================
  // COMPANY GROUPS & TAGS
  // =====================================================================================
  const extractCompanyGroupsFromTags = (tags: string[]): string[] => {
    if (!tags?.length) {
      return [];
    }
    const companyGroups: string[] = [];
    tags.forEach((tag) => {
      if (tag?.includes('group:')) {
        companyGroups.push(tag.replace('group:', ''));
      }
    });
    return companyGroups;
  };

  const convertCompanyGroupsToTags = (companyGroups: string[]): string[] => {
    if (!companyGroups?.length) {
      return [];
    }
    const tags: string[] = [];
    companyGroups.forEach((group) => {
      if (group) {
        tags.push(`group:${group}`);
      }
    });
    return tags;
  };

  // =====================================================================================
  // VAT VALIDATION
  // =====================================================================================
  const hasValidatedVat = ref(false);
  const vatValid = ref(false);
  const vatInvalid = ref(false);
  const vatValidating = ref(false);
  const vatNumberValidated = ref('');
  const vatValidation = ref<CustomerVatValidation>();
  const vatValidationSummary = ref<DataItem[]>([]);

  // Set when a check starts, so a number still being checked isn't sent twice
  // and a slow answer for an earlier number is dropped.
  let latestVatNumber = '';

  const validateVatNumber = async (vatNumber: string) => {
    if (vatNumber === latestVatNumber) {
      return;
    }
    latestVatNumber = vatNumber;
    vatValidating.value = true;
    vatInvalid.value = false;
    try {
      const validation = await customerApi.validateVatNumber(vatNumber);
      if (vatNumber !== latestVatNumber) return;
      vatValidation.value = validation;
      if (vatValidation.value) {
        vatValidationSummary.value = Object.keys(vatValidation.value)
          .filter((key) => {
            return key === 'name' || key === 'address';
          })
          .map((key) => ({
            label: key === 'address' ? t(`${key}.title`) : t(key),
            value:
              vatValidation.value?.[key as keyof CustomerVatValidation] ?? '',
          }));
      }
      vatValid.value = vatValidation.value.valid;
      // When VIES is down the API still answers 200 with `valid: false`, but
      // only a real answer repeats the number.
      vatInvalid.value = !validation.valid && !!validation.vatNumber;
    } catch (error) {
      geinsLogInfo(
        'VAT number could not be validated using VEIS :::',
        getErrorMessage(error),
      );
    } finally {
      if (vatNumber === latestVatNumber) {
        hasValidatedVat.value = true;
        vatValidating.value = false;
        vatNumberValidated.value = vatNumber;
      }
    }
  };

  // =====================================================================================
  // ADDRESS MANAGEMENT
  // =====================================================================================
  const getAddresses = (
    billing: AddressUpdate,
    shipping?: AddressUpdate,
  ): AddressUpdate[] => {
    const addresses: AddressUpdate[] = [];
    const billingType = shipping ? 'billing' : 'billingandshipping';

    addresses.push({
      ...billing,
      addressType: billingType,
    });

    if (shipping) {
      addresses.push({
        ...shipping,
        addressType: 'shipping',
      });
    }
    return addresses;
  };

  return {
    // Company management
    deleteCompany,
    // Tags & Groups
    extractCompanyGroupsFromTags,
    convertCompanyGroupsToTags,
    // VAT validation
    hasValidatedVat: readonly(hasValidatedVat),
    vatValid: readonly(vatValid),
    vatInvalid: readonly(vatInvalid),
    vatValidating: readonly(vatValidating),
    vatNumberValidated: readonly(vatNumberValidated),
    vatValidation: readonly(vatValidation),
    vatValidationSummary,
    validateVatNumber,
    // Address helpers
    getAddresses,
    addressSchema: buildAddressSchema(t),
    lockedAddressSchema: buildLockedAddressSchema(t),
  };
};
