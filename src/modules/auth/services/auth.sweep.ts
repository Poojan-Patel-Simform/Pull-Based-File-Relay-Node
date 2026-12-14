import { logger } from '../../../core/logger.js';
import { disconnectLogin } from '../../../realtime/server.js';
import { LOGIN_SWEEP_INTERVAL_MS } from '../auth.config.js';
import { purgeExpiredLogins } from './auth.service.js';

/** Periodically deletes expired Logins. Runs in-process (ADR 0002); the timer never blocks exit. */
export function startLoginSweep(): void {
  const run = (): void => {
    purgeExpiredLogins()
      .then((ids) => {
        for (const id of ids) disconnectLogin(id);
        if (ids.length > 0) logger.info({ count: ids.length }, 'Purged expired logins');
      })
      .catch((err: unknown) => {
        logger.error({ err }, 'Login sweep failed');
      });
  };
  run();
  setInterval(run, LOGIN_SWEEP_INTERVAL_MS).unref();
}
