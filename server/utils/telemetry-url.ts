const MASK = '***';

// Query keys Studio itself sends, whose values hold no personal data and help
// when reading a trace or a log. Every other value is masked.
const READABLE_QUERY_KEYS = new Set([
  'action',
  'defaultChannel',
  'defaultCountry',
  'defaultCurrency',
  'fields',
  'from',
  'language',
  'page',
  'pageSize',
  'to',
  'trashed',
]);

/**
 * Masks the value of every query key outside a short list of known-safe keys,
 * so a URL can be logged or traced without the data a caller put in it.
 *
 * @param query - query string, with or without the leading `?`
 * @returns the query with masked values, keeping a leading `?` if one was given
 */
export function maskQuery(query: string): string {
  const prefix = query.startsWith('?') ? '?' : '';
  const body = prefix ? query.slice(1) : query;
  if (!body) return query;
  const pairs = body.split('&').map((pair) => {
    const separator = pair.indexOf('=');
    // A pair without `=` can be a bare value, such as a pasted email address.
    if (separator === -1) {
      return pair === '' || READABLE_QUERY_KEYS.has(decodeKey(pair))
        ? pair
        : MASK;
    }
    const key = pair.slice(0, separator);
    return READABLE_QUERY_KEYS.has(decodeKey(key)) ? pair : `${key}=${MASK}`;
  });
  return prefix + pairs.join('&');
}

/** Masks the query values ({@link maskQuery}) and any user info of a URL. */
export function maskUrl(url: string): string {
  const queryStart = url.indexOf('?');
  const base = queryStart === -1 ? url : url.slice(0, queryStart);
  const withoutUserInfo = base.replace(
    /^([a-z][a-z0-9+.-]*:\/\/)[^/@]*@/i,
    `$1${MASK}@`,
  );
  return queryStart === -1
    ? withoutUserInfo
    : withoutUserInfo + maskQuery(url.slice(queryStart));
}

function decodeKey(key: string): string {
  try {
    return decodeURIComponent(key.replace(/\+/g, ' '));
  } catch {
    return key;
  }
}

// Endpoint names are lowercase words joined by hyphens (`sales-reps`, `list`);
// anything else in a path is an id, a code or a file name.
const NAME_SEGMENT = /^[a-z]+(?:-[a-z]+)*$/;

/**
 * A low-cardinality route for a request path, for span names and the
 * `http.route` metric attribute: every segment that isn't an endpoint name
 * becomes `{id}`, e.g. `/api/wholesale/sales-reps/r1/accounts` becomes
 * `/api/wholesale/sales-reps/{id}/accounts`.
 */
export function routeTemplate(path: string): string {
  const pathname = path.split('?')[0] ?? '';
  return pathname
    .split('/')
    .map((segment) =>
      segment === '' || NAME_SEGMENT.test(segment) ? segment : '{id}',
    )
    .join('/');
}
