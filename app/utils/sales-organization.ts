import type {
  SalesOrganizationBase,
  SalesOrganizationDeleteCheck,
} from '#shared/types';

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
