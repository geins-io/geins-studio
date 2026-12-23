import { log } from './log';

const logger = log('deployment.ts');
/**
 * Gets the base URL configured for the build's environment.
 *
 * A Vercel preview gets its branch URL; otherwise BASE_URL. Without either it
 * is empty, and `useAppUrl` links to the address the app was opened at.
 *
 * @returns The configured base URL, or an empty string
 */
export function getBaseUrl() {
  if (
    process.env.VERCEL &&
    process.env.VERCEL_ENV === 'preview' &&
    process.env.VERCEL_TARGET_ENV === 'preview'
  ) {
    return `https://${process.env.VERCEL_BRANCH_URL}`;
  }
  if (
    (process.env.VERCEL_TARGET_ENV === 'production' ||
      process.env.VERCEL_TARGET_ENV === 'qa') &&
    !process.env.BASE_URL
  ) {
    logger.geinsLogWarn(
      `BASE_URL is not set in ${process.env.VERCEL_TARGET_ENV} environment. Links will use the request's own host.`,
    );
  }
  return process.env.BASE_URL ?? '';
}

/**
 * Whether the dev-only pages under `app/pages/dev/**` are part of the build.
 *
 * Read from `nuxt.config.ts` so the routes are dropped at build time, not
 * hidden at runtime — the harness copy is hardcoded English and must not reach
 * the bundle. `import.meta.dev` is false on every Vercel build, and the QA
 * project deploys as production against the QA API, so the opt-in flag is set
 * on the QA and preview projects and never on prod. Local `nuxt dev` gets the
 * pages without it.
 */
export function includeDevPages() {
  return (
    process.env.NODE_ENV !== 'production' ||
    process.env.INCLUDE_DEV_PAGES === 'true'
  );
}
