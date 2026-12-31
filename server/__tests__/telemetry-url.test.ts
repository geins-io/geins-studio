// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { describeProblem } from '../utils/error-logging';
import { maskQuery, maskUrl, routeTemplate } from '../utils/telemetry-url';

describe('maskQuery', () => {
  it('masks every value except those of known-safe keys', () => {
    expect(maskQuery('search=jane%40example.com&fields=id,name&q=')).toBe(
      'search=***&fields=id,name&q=***',
    );
  });

  it('keeps a leading ? and an empty query, and masks a bare value', () => {
    expect(maskQuery('?email=a&jane%40example.com&trashed&language=sv')).toBe(
      '?email=***&***&trashed&language=sv',
    );
    expect(maskQuery('?')).toBe('?');
    expect(maskQuery('')).toBe('');
  });

  it('matches encoded keys by their decoded name', () => {
    expect(maskQuery('page%53ize=50&na%6De=x')).toBe(
      'page%53ize=50&na%6De=***',
    );
  });
});

describe('maskUrl', () => {
  it('masks query values and user info, keeping the path', () => {
    expect(
      maskUrl(
        'https://user:pw@api.test/v1/customer/7/list?search=jane&fields=id',
      ),
    ).toBe('https://***@api.test/v1/customer/7/list?search=***&fields=id');
  });

  it('leaves a URL without query or user info unchanged', () => {
    expect(maskUrl('https://api.test/v1/x')).toBe('https://api.test/v1/x');
  });
});

describe('routeTemplate', () => {
  it('replaces every segment that is not an endpoint name with {id}', () => {
    expect(routeTemplate('/api/wholesale/sales-reps/rep-1/accounts')).toBe(
      '/api/wholesale/sales-reps/{id}/accounts',
    );
    expect(
      routeTemplate(
        '/api/media/assets/3f2b8c1e-0d5a-4c4e-9a51-2b7f9e1c0a11/restore',
      ),
    ).toBe('/api/media/assets/{id}/restore');
    expect(routeTemplate('/api/account/language/sv-SE')).toBe(
      '/api/account/language/{id}',
    );
    expect(routeTemplate('/api/media/tickets/t1/blob/logo.png?x=1')).toBe(
      '/api/media/tickets/{id}/blob/{id}',
    );
  });

  it('keeps names and a trailing slash', () => {
    expect(routeTemplate('/api/product/list/')).toBe('/api/product/list/');
  });
});

describe('describeProblem', () => {
  it('keeps the type, title, status and trace id of a problem', () => {
    expect(
      describeProblem({
        type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
        title: 'One or more validation errors occurred.',
        status: 400,
        detail: 'jane@example.com is already taken',
        errors: { email: ['jane@example.com is already taken'] },
        traceId: '00-abc-def-01',
      }),
    ).toEqual({
      type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
      title: 'One or more validation errors occurred.',
      status: 400,
      traceId: '00-abc-def-01',
    });
  });

  it('is undefined without a response body', () => {
    expect(describeProblem(undefined)).toBeUndefined();
    expect(describeProblem('Bad gateway')).toBeUndefined();
  });
});
