// @vitest-environment node
import { describe, it, expect } from 'vitest';
import type { SalesGrant, SalesRep } from '#shared/types';
import {
  companiesByDistrict,
  grantedNames,
  groupByKeys,
  holderNamesByDistrict,
  namesById,
  salesRepsByOrganization,
} from '../sales-list';

const grant = (_id: string): SalesGrant => ({
  _id,
  _type: '',
  source: 'sonora',
  readOnly: false,
});

const rep = (
  _id: string,
  salesOrganizationId: string,
  districtIds: string[] = [],
): SalesRep => ({
  _id,
  _type: 'geins.wholesale_sales_rep',
  salesOrganizationId,
  salesOrganizationName: salesOrganizationId,
  displayName: _id,
  active: true,
  apiUsername: '',
  districts: districtIds.map(grant),
  accounts: [],
});

const ids = (groups: Map<string, { _id: string }[]>) =>
  Object.fromEntries(
    [...groups].map(([key, items]) => [key, items.map((item) => item._id)]),
  );

describe('groupByKeys', () => {
  it('keeps input order and puts an item under each of its keys once', () => {
    const groups = groupByKeys(
      [
        { _id: 'a', keys: ['x', 'y', 'x'] },
        { _id: 'b', keys: [] },
        { _id: 'c', keys: ['x'] },
      ],
      (item) => item.keys,
    );
    expect(ids(groups)).toEqual({ x: ['a', 'c'], y: ['a'] });
  });
});

describe('salesRepsByOrganization', () => {
  it('groups the reps by their organisation', () => {
    const groups = salesRepsByOrganization([
      rep('r1', 'o1'),
      rep('r2', 'o2'),
      rep('r3', 'o1'),
    ]);
    expect(ids(groups)).toEqual({ o1: ['r1', 'r3'], o2: ['r2'] });
  });
});

describe('holderNamesByDistrict', () => {
  it('names organisations first, then reps with their organisation', () => {
    const holders = holderNamesByDistrict(
      [
        { name: 'Acme', districts: [grant('d1')] },
        { name: 'Nord', districts: [grant('d1'), grant('d2')] },
      ],
      [rep('r1', 'Acme', ['d1']), rep('r2', 'Nord', ['d3'])],
    );
    expect(Object.fromEntries(holders)).toEqual({
      d1: ['Acme', 'Nord', 'r1 – Acme'],
      d2: ['Nord'],
      d3: ['r2 – Nord'],
    });
  });

  it("doesn't count a rep that only has the district through its organisation", () => {
    const holders = holderNamesByDistrict(
      [{ name: 'Acme', districts: [grant('d1')] }],
      [rep('r1', 'Acme')],
    );
    expect(holders.get('d1')).toEqual(['Acme']);
  });

  it('counts two holders with the same name separately', () => {
    const holders = holderNamesByDistrict(
      [],
      [rep('r1', 'Acme', ['d1']), rep('r1', 'Acme', ['d1'])],
    );
    expect(holders.get('d1')).toHaveLength(2);
  });
});

describe('companiesByDistrict', () => {
  it('groups placed companies and leaves out the ones in no district', () => {
    const groups = companiesByDistrict([
      { _id: 'c1', salesDistrictId: 'd1' },
      { _id: 'c2', salesDistrictId: '' },
      { _id: 'c3', salesDistrictId: 'd1' },
      { _id: 'c4', salesDistrictId: 'd2' },
    ]);
    expect(ids(groups)).toEqual({ d1: ['c1', 'c3'], d2: ['c4'] });
  });
});

describe('grantedNames', () => {
  const names = namesById([
    { _id: 'd1', name: 'North' },
    { _id: 'd2', name: 'South' },
  ]);

  it('names the grants in grant order', () => {
    expect(grantedNames([grant('d2'), grant('d1')], names)).toEqual([
      'South',
      'North',
    ]);
  });

  it('leaves out a grant whose name is unknown', () => {
    expect(grantedNames([grant('d1'), grant('gone')], names)).toEqual([
      'North',
    ]);
  });

  it('reads missing grants as none', () => {
    expect(grantedNames(undefined, names)).toEqual([]);
  });
});
