import type {
  CustomerCompany,
  DataItemBadgeVariant,
  SalesOrganizationBase,
  SalesOrganizationDeleteCheck,
  SalesOrganizationType,
  SalesOrganizationUpdate,
} from '#shared/types';

/** Each type's badge tone, on the list and in the summary alike. */
export const SALES_ORGANIZATION_TYPE_VARIANTS: Record<
  SalesOrganizationType,
  DataItemBadgeVariant
> = {
  internal: 'info',
  external: 'purple',
};

/**
 * Only sales reps keep an organisation from being deleted — the default and
 * the last internal team included. Deactivating is allowed for the default too:
 * the API promotes the next oldest active internal team.
 */
export function salesOrganizationDeleteCheck(
  organization: Pick<SalesOrganizationBase, 'type' | 'active'>,
  {
    salesRepCount,
    internalCount,
  }: { salesRepCount: number; internalCount: number },
): SalesOrganizationDeleteCheck {
  const blocked = salesRepCount > 0;
  return {
    blocked,
    canDeactivate: blocked && organization.active,
    lastInternal: organization.type === 'internal' && internalCount <= 1,
  };
}

type SalesOrganizationLinkValues = Pick<SalesOrganizationBase, 'type'> & {
  linkCompany?: boolean;
  accountId?: string;
};

/** The linked company the form asks for: only an external organisation with the switch on has one. */
export function salesOrganizationAccountId(
  values: SalesOrganizationLinkValues,
): string {
  return values.type === 'external' && values.linkCompany
    ? (values.accountId ?? '')
    : '';
}

/**
 * The create form's start for "New sales organisation for this company": named
 * after the company, External and linked to it. A company that's missing or
 * already is an organisation (it can be linked to one only) starts a plain one.
 */
export function salesOrganizationFromCompany(
  company?: Pick<
    CustomerCompany,
    '_id' | 'name' | 'salesOrganizationId'
  > | null,
): Pick<SalesOrganizationBase, 'name' | 'type' | 'accountId'> | undefined {
  if (!company?._id || company.salesOrganizationId) return undefined;
  return { name: company.name, type: 'external', accountId: company._id };
}

/**
 * The PATCH body. The type is fixed at create, so it's never sent. Tags go as
 * the whole list (it replaces the stored one). `accountId` goes only when the
 * link changed: `''` unlinks, and leaving it out keeps it.
 */
export function salesOrganizationUpdateBody(
  values: SalesOrganizationLinkValues &
    Pick<SalesOrganizationBase, 'name' | 'tags'>,
  { active, savedAccountId }: { active: boolean; savedAccountId: string },
): SalesOrganizationUpdate {
  const accountId = salesOrganizationAccountId(values);
  return {
    name: values.name.trim(),
    active,
    tags: [...new Set((values.tags ?? []).map((tag) => tag.trim()))].filter(
      Boolean,
    ),
    ...(accountId !== savedAccountId && { accountId }),
  };
}
