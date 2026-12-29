import type {
  CustomerCompany,
  CustomerCompanyCreate,
  CustomerCompanyUpdate,
  CompanyBuyer,
  CompanyBuyerCreate,
  CompanyBuyerUpdate,
  CustomerVatValidation,
  CustomerCompanyApiOptions,
  CustomerCompanyQuery,
  CustomerCompanySummary,
  Customer,
  CustomerCreate,
  CustomerUpdate,
  ApiOptions,
  GeinsErrorContext,
  PagedResult,
  SalesDistrict,
  SalesDistrictAccountQuery,
  SalesDistrictCreate,
  SalesDistrictPlacedAccount,
  SalesDistrictQuery,
  SalesDistrictSummary,
  SalesDistrictUpdate,
  SalesOrganization,
  SalesOrganizationAccount,
  SalesOrganizationAccountQuery,
  SalesOrganizationCreate,
  SalesOrganizationQuery,
  SalesOrganizationSummary,
  SalesOrganizationUpdate,
  SalesRep,
  SalesRepAccount,
  SalesRepAccountQuery,
  SalesRepCreate,
  SalesRepInvite,
  SalesRepQuery,
  SalesRepUpdate,
  SalesCoverage,
} from '#shared/types';
import { buildQueryObject } from '#shared/utils/api-query';
import { ENTITIES } from '#shared/utils/entities';
import { fetchAllPages, MAX_PAGE_SIZE } from '#shared/utils/sales-district';
import type { RepoFetchOptions } from './entity-base';
import type { NitroFetchRequest, $Fetch } from 'nitropack';

const BASE_ENDPOINT = '/wholesale';
const SALES_REP_ENDPOINT = ENTITIES.sales_rep.endpoint;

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

  const salesOrganizationEndpoint = ENTITIES.sales_organisation.endpoint;
  const grantErrorContext: GeinsErrorContext = {
    action: 'updating',
    entity: ENTITIES.sales_organisation.key,
  };
  const salesOrganizationRepo = repo.entity<
    SalesOrganization,
    SalesOrganizationCreate,
    SalesOrganizationUpdate
  >(ENTITIES.sales_organisation, fetch);

  const salesRepRepo = repo.entity<SalesRep, SalesRepCreate, SalesRepUpdate>(
    ENTITIES.sales_rep,
    fetch,
  );
  const querySalesReps = async (
    body: SalesRepQuery = {},
    fetchOptions?: RepoFetchOptions,
  ): Promise<PagedResult<SalesRep>> =>
    await fetch<PagedResult<SalesRep>>(`${SALES_REP_ENDPOINT}/query`, {
      method: 'POST',
      body,
      ...fetchOptions,
    });

  const queryCompanies = async (
    body: CustomerCompanyQuery = {},
    fetchOptions?: RepoFetchOptions,
  ): Promise<PagedResult<CustomerCompanySummary>> =>
    await fetch<PagedResult<CustomerCompanySummary>>(
      `${companyEndpoint}/query`,
      { method: 'POST', body, ...fetchOptions },
    );

  return {
    company: {
      ...companyRepo,
      query: queryCompanies,
      /** Every page of `query`, so every matching company. A read, so no error toast. */
      async queryAll(
        body: Omit<CustomerCompanyQuery, 'page' | 'pageSize'> = {},
      ): Promise<CustomerCompanySummary[]> {
        return await fetchAllPages((page) =>
          queryCompanies(
            { ...body, page, pageSize: MAX_PAGE_SIZE },
            { suppressErrorToast: true },
          ),
        );
      },
      tags: {
        async get(): Promise<string[]> {
          return await fetch<string[]>(`${companyEndpoint}/tag/list`);
        },
      },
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
        // One company at a time. Both answer 422 for a read-only placement
        // (and `add` for a read-only district).
        account: {
          /** Places the company here, moving it out of any other district. */
          async add(
            accountId: string,
            fetchOptions?: RepoFetchOptions,
          ): Promise<void> {
            await fetch<null>(
              `${districtEndpoint}/${districtId}/accounts/${accountId}`,
              { method: 'PUT', ...fetchOptions },
            );
          },
          /** Leaves the company in no district. */
          async remove(
            accountId: string,
            fetchOptions?: RepoFetchOptions,
          ): Promise<void> {
            await fetch<null>(
              `${districtEndpoint}/${districtId}/accounts/${accountId}`,
              { method: 'DELETE', ...fetchOptions },
            );
          },
        },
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
    salesOrganization: {
      ...salesOrganizationRepo,
      /** Every organisation with its grants. The endpoint has no `/list` route. */
      async list(
        options?: ApiOptions<string>,
        fetchOptions?: RepoFetchOptions,
      ): Promise<SalesOrganization[]> {
        return await fetch<SalesOrganization[]>(salesOrganizationEndpoint, {
          query: buildQueryObject(options),
          ...fetchOptions,
        });
      },
      /** Every tag in use, ordered by name. */
      async tags(): Promise<string[]> {
        return await fetch<string[]>(`${salesOrganizationEndpoint}/tags`);
      },
      /** The summaries, with rep, district and company counts. A read, so no error toast. */
      async query(
        query: SalesOrganizationQuery = {},
      ): Promise<PagedResult<SalesOrganizationSummary>> {
        return await fetch<PagedResult<SalesOrganizationSummary>>(
          `${salesOrganizationEndpoint}/query`,
          { method: 'POST', body: query, suppressErrorToast: true },
        );
      },
      id: (salesOrganizationId: string) => ({
        /**
         * Every active company the organisation's own grants reach, directly
         * or through a district, sorted by name. None for an inactive
         * organisation. A read, so no error toast.
         */
        async accounts(
          query: SalesOrganizationAccountQuery = {},
          fetchOptions?: { signal?: AbortSignal },
        ): Promise<PagedResult<SalesOrganizationAccount>> {
          return await fetch<PagedResult<SalesOrganizationAccount>>(
            `${salesOrganizationEndpoint}/${salesOrganizationId}/accounts/query`,
            {
              method: 'POST',
              body: query,
              suppressErrorToast: true,
              ...fetchOptions,
            },
          );
        },
        // Each replaces the whole list; 422 for an unknown id.
        grants: {
          async replaceDistricts(
            districtIds: string[],
            fetchOptions?: RepoFetchOptions,
          ): Promise<void> {
            await fetch<null>(
              `${salesOrganizationEndpoint}/${salesOrganizationId}/districts`,
              {
                method: 'PUT',
                body: { districtIds },
                errorContext: grantErrorContext,
                ...fetchOptions,
              },
            );
          },
          /** Leaves the linked company (`accountId`) as it is. */
          async replaceAccounts(
            accountIds: string[],
            fetchOptions?: RepoFetchOptions,
          ): Promise<void> {
            await fetch<null>(
              `${salesOrganizationEndpoint}/${salesOrganizationId}/accounts`,
              {
                method: 'PUT',
                body: { accountIds },
                errorContext: grantErrorContext,
                ...fetchOptions,
              },
            );
          },
        },
        /** Active and inactive reps. */
        async salesRepCount(): Promise<number> {
          const result = await fetch<PagedResult<unknown>>(
            `${SALES_REP_ENDPOINT}/query`,
            {
              method: 'POST',
              body: {
                salesOrganizationIds: [salesOrganizationId],
                pageSize: 1,
              },
              suppressErrorToast: true,
            },
          );
          return result.totalCount;
        },
      }),
    },
    salesRep: {
      // DELETE also removes the rep's grants, and its login unless the person
      // is an active buyer.
      ...salesRepRepo,
      query: querySalesReps,
      /** Every page of `query`, so every matching rep. A read, so no error toast. */
      async queryAll(
        body: Omit<SalesRepQuery, 'page' | 'pageSize'> = {},
      ): Promise<SalesRep[]> {
        return await fetchAllPages((page) =>
          querySalesReps(
            { ...body, page, pageSize: MAX_PAGE_SIZE },
            { suppressErrorToast: true },
          ),
        );
      },
      id: (salesRepId: string) => {
        const accountEndpoint = `${SALES_REP_ENDPOINT}/${salesRepId}/accounts`;
        // The replace-all PUTs answer 422 unless the list keeps every
        // read-only grant (`salesRepGrantList`).
        const grantErrorContext: GeinsErrorContext = {
          action: 'updating',
          entity: ENTITIES.sales_rep.key,
        };
        return {
          /** The rep's own districts. */
          districts: {
            /** Replaces the whole list. */
            async replace(
              districtIds: string[],
              fetchOptions?: RepoFetchOptions,
            ): Promise<void> {
              await fetch<null>(
                `${SALES_REP_ENDPOINT}/${salesRepId}/districts`,
                {
                  method: 'PUT',
                  body: { districtIds },
                  errorContext: grantErrorContext,
                  ...fetchOptions,
                },
              );
            },
          },
          /**
           * Sends the channel's password reset email. 422 when the rep or its
           * organisation is inactive, or the rep has no storefront user.
           */
          async invite(body: SalesRepInvite): Promise<void> {
            await fetch<null>(`${SALES_REP_ENDPOINT}/${salesRepId}/invite`, {
              method: 'POST',
              body,
            });
          },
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
          accounts: {
            /** Replaces the rep's own companies, the whole list. */
            async replace(
              accountIds: string[],
              fetchOptions?: RepoFetchOptions,
            ): Promise<void> {
              await fetch<null>(accountEndpoint, {
                method: 'PUT',
                body: { accountIds },
                errorContext: grantErrorContext,
                ...fetchOptions,
              });
            },
            /**
             * One page of the companies the rep can act for, through its
             * organisation's grants or its own. Leaves out inactive companies,
             * and answers none for an inactive rep or organisation. A read, so
             * no error toast.
             */
            async query(
              body: SalesRepAccountQuery = {},
            ): Promise<PagedResult<SalesRepAccount>> {
              return await fetch<PagedResult<SalesRepAccount>>(
                `${accountEndpoint}/query`,
                { method: 'POST', body, suppressErrorToast: true },
              );
            },
            /**
             * Every company the rep can act for (every page), through its
             * organisation's grants or its own. Leaves out inactive companies,
             * and answers none for an inactive rep or organisation. A read, so
             * no error toast.
             */
            async queryAll(): Promise<SalesRepAccount[]> {
              return await fetchAllPages((page) =>
                fetch<PagedResult<SalesRepAccount>>(
                  `${accountEndpoint}/query`,
                  {
                    method: 'POST',
                    body: { page, pageSize: MAX_PAGE_SIZE },
                    suppressErrorToast: true,
                  },
                ),
              );
            },
          },
        };
      },
    },
  };
}
