import type {
  CustomerCompany,
  CustomerCompanyCreate,
  CustomerCompanyUpdate,
  CompanyBuyer,
  CompanyBuyerCreate,
  CompanyBuyerUpdate,
  CustomerVatValidation,
  CustomerCompanyApiOptions,
  Customer,
  CustomerCreate,
  CustomerUpdate,
  ApiOptions,
  PagedResult,
  SalesDistrict,
  SalesDistrictCreate,
  SalesDistrictUpdate,
  SalesDistrictSummary,
  SalesDistrictQuery,
  SalesDistrictPlacedAccount,
  SalesDistrictAccountQuery,
  SalesOrganization,
  SalesRep,
  SalesRepQuery,
  SalesCoverage,
} from '#shared/types';
import { buildQueryObject } from '#shared/utils/api-query';
import { ENTITIES } from '#shared/utils/entities';
import type { RepoFetchOptions } from './entity-base';
import type { NitroFetchRequest, $Fetch } from 'nitropack';

const BASE_ENDPOINT = '/wholesale';

/**
 * Repository for managing customer company operations
 */
export function customerRepo(fetch: $Fetch<unknown, NitroFetchRequest>) {
  const companyEndpoint = ENTITIES.company.endpoint;
  const companyRepo = repo.entity<
    CustomerCompany,
    CustomerCompanyCreate,
    CustomerCompanyUpdate,
    CustomerCompanyApiOptions
  >(ENTITIES.company, fetch);

  const buyerEndpoint = ENTITIES.buyer.endpoint;
  const buyerRepo = repo.entityBase<CompanyBuyer>(buyerEndpoint, fetch);

  const subCustomerRepo = repo.entity<Customer, CustomerCreate, CustomerUpdate>(
    ENTITIES.customer,
    fetch,
  );

  const districtEndpoint = ENTITIES.district.endpoint;
  const districtRepo = repo.entity<
    SalesDistrict,
    SalesDistrictCreate,
    SalesDistrictUpdate
  >(ENTITIES.district, fetch);

  return {
    company: {
      ...companyRepo,
      tags: {
        async get(): Promise<string[]> {
          return await fetch<string[]>(`${companyEndpoint}/tag/list`);
        },
      },
      /** The active organisations and reps that sell to the company. */
      async salesCoverage(
        companyId: string,
        fetchOptions?: RepoFetchOptions,
      ): Promise<SalesCoverage> {
        return await fetch<SalesCoverage>(
          `${companyEndpoint}/${companyId}/sales-coverage`,
          fetchOptions,
        );
      },
      id: (companyId: string) => {
        const companyIdEndpoint = `${companyEndpoint}/${companyId}`;

        const companyBuyerEndpoint = `${companyIdEndpoint}/buyer`;
        const buyerEntityRepo = repo.entity<
          CompanyBuyer,
          CompanyBuyerCreate,
          CompanyBuyerUpdate
        >({ endpoint: companyBuyerEndpoint, key: 'buyer' }, fetch);
        return {
          buyer: {
            ...buyerEntityRepo,
            async assign(id: string): Promise<void> {
              await fetch<null>(`${companyBuyerEndpoint}/${id}`, {
                method: 'POST',
              });
            },
          },
        };
      },
    },
    buyer: {
      ...buyerRepo,
    },
    validateVatNumber: async (
      vatNumber: string,
    ): Promise<CustomerVatValidation> => {
      return await fetch<CustomerVatValidation>(
        `${BASE_ENDPOINT}/validateVatNumber/${vatNumber}`,
        {
          method: 'POST',
          // VAT validity is surfaced inline in the form, so a failed/invalid
          // lookup must not raise the global error toast.
          suppressErrorToast: true,
        },
      );
    },
    customer: {
      ...subCustomerRepo,
    },
    salesDistrict: {
      ...districtRepo,
      // The collection answers at the endpoint itself, not `…/list`.
      async list(
        options?: ApiOptions<string>,
        fetchOptions?: RepoFetchOptions,
      ): Promise<SalesDistrict[]> {
        return await fetch<SalesDistrict[]>(districtEndpoint, {
          query: buildQueryObject(options),
          ...fetchOptions,
        });
      },
      async query(
        body: SalesDistrictQuery = {},
        fetchOptions?: RepoFetchOptions,
      ): Promise<PagedResult<SalesDistrictSummary>> {
        return await fetch<PagedResult<SalesDistrictSummary>>(
          `${districtEndpoint}/query`,
          { method: 'POST', body, ...fetchOptions },
        );
      },
      id: (districtId: string) => ({
        accounts: {
          async query(
            body: SalesDistrictAccountQuery = {},
            fetchOptions?: RepoFetchOptions,
          ): Promise<PagedResult<SalesDistrictPlacedAccount>> {
            return await fetch<PagedResult<SalesDistrictPlacedAccount>>(
              `${districtEndpoint}/${districtId}/accounts/query`,
              { method: 'POST', body, ...fetchOptions },
            );
          },
        },
      }),
    },
    // Read-only stand-in until the sales organisation entity lands.
    salesOrganization: {
      /** Every organisation with its grants. The endpoint has no `/list` route. */
      async list(): Promise<SalesOrganization[]> {
        return await fetch<SalesOrganization[]>(
          `${BASE_ENDPOINT}/sales-organizations`,
        );
      },
    },
    salesRep: {
      async query(
        body: SalesRepQuery = {},
        fetchOptions?: RepoFetchOptions,
      ): Promise<PagedResult<SalesRep>> {
        return await fetch<PagedResult<SalesRep>>(
          `${BASE_ENDPOINT}/sales-reps/query`,
          { method: 'POST', body, ...fetchOptions },
        );
      },
      id: (salesRepId: string) => {
        const accountEndpoint = `${BASE_ENDPOINT}/sales-reps/${salesRepId}/accounts`;
        return {
          /** Grants the rep one company directly; its other grants stay. */
          account: {
            async add(accountId: string): Promise<void> {
              await fetch<null>(`${accountEndpoint}/${accountId}`, {
                method: 'PUT',
              });
            },
            /** A read-only grant answers 422. */
            async remove(accountId: string): Promise<void> {
              await fetch<null>(`${accountEndpoint}/${accountId}`, {
                method: 'DELETE',
              });
            },
          },
        };
      },
    },
  };
}
