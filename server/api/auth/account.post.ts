import { createError, defineEventHandler, readBody } from 'h3';
import { selectAccount, toClientSession } from '../../utils/geins-session';

/**
 * Picks the account, at login and from the sidebar switcher, through a Geins
 * refresh for it: the access token then carries that account only, so its
 * size doesn't grow with the user's accounts. The client calls this under its
 * refresh lock, since the refresh may rotate the tokens.
 */
export default defineEventHandler(async (event) => {
  const { accountKey } =
    (await readBody<{ accountKey?: unknown }>(event)) ?? {};
  if (typeof accountKey !== 'string' || !accountKey) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing account key',
    });
  }
  return toClientSession(await selectAccount(event, accountKey));
});
