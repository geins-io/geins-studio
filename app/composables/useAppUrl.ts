export interface UseAppUrlReturnType {
  /** The configured base URL, or else the origin Studio was opened at. */
  origin: string;
  /** An absolute URL to `path` in Studio, for links that leave the app (e-mails). */
  appUrl: (path: string) => string;
}

/**
 * Builds absolute links back to Studio.
 *
 * `runtimeConfig.public.baseUrl` (NUXT_PUBLIC_BASE_URL) wins when it is set,
 * for a deploy that must link to one canonical host. Otherwise the links use
 * the address of the current request: the browser's own origin, or on the
 * server the forwarded host, as the API proxy and CSRF check read it.
 */
export const useAppUrl = (): UseAppUrlReturnType => {
  const configured = String(useRuntimeConfig().public.baseUrl ?? '').replace(
    /\/+$/,
    '',
  );
  const origin = configured || useRequestURL({ xForwardedHost: true }).origin;

  const appUrl = (path: string) =>
    `${origin}${path.startsWith('/') ? path : `/${path}`}`;

  return { origin, appUrl };
};
