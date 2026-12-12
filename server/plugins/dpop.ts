import { defineNitroPlugin } from 'nitropack/runtime';
import { log } from '#shared/utils/log';
import { dpopKey } from '../utils/dpop';

// The thumbprint is public. It's what Geins needs to revoke every token bound
// to this deployment if NUXT_APP_SECRET leaks; the private key is never logged.
export default defineNitroPlugin(() => {
  const { geinsLogInfo, geinsLogError } = log('server/plugins/dpop.ts');
  dpopKey().then(
    ({ thumbprint }) => geinsLogInfo(`DPoP key thumbprint: ${thumbprint}`),
    (error: unknown) =>
      geinsLogError(
        'DPoP key not derived, so sign-in and refresh fail:',
        error instanceof Error ? error.message : error,
      ),
  );
});
