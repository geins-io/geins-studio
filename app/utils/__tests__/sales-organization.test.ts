// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { salesOrganizationDeleteCheck } from '../sales-organization';

describe('salesOrganizationDeleteCheck', () => {
  it('blocks the delete while the organisation has reps', () => {
    expect(
      salesOrganizationDeleteCheck(
        { type: 'external', active: true },
        { salesRepCount: 2, internalCount: 1 },
      ),
    ).toEqual({ blocked: true, canDeactivate: true, lastInternal: false });
  });

  it('offers no deactivate for an inactive organisation with reps', () => {
    expect(
      salesOrganizationDeleteCheck(
        { type: 'external', active: false },
        { salesRepCount: 1, internalCount: 1 },
      ).canDeactivate,
    ).toBe(false);
  });

  it('allows deleting the last internal team without reps, with a warning', () => {
    expect(
      salesOrganizationDeleteCheck(
        { type: 'internal', active: true },
        { salesRepCount: 0, internalCount: 1 },
      ),
    ).toEqual({ blocked: false, canDeactivate: false, lastInternal: true });
  });

  it('does not warn while another internal team is left', () => {
    expect(
      salesOrganizationDeleteCheck(
        { type: 'internal', active: true },
        { salesRepCount: 0, internalCount: 2 },
      ).lastInternal,
    ).toBe(false);
  });
});
