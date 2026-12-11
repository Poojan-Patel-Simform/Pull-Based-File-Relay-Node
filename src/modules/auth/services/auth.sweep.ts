import { logger } from '../../../core/logger.js';
import { LOGIN_SWEEP_INTERVAL_MS } from '../auth.config.js';
import { purgeExpiredLogins } from './auth.service.js';

/** Periodically deletes expired Logins. Runs in-process (ADR 0002); the timer never blocks exit. */
export function startLoginSweep(): void {
  const run = (): void => {
    purgeExpiredLogins()
      .then((count) => {
        if (count > 0) logger.info({ count }, 'Purged expired logins');
      })
      .catch((err: unknown) => {
        logger.error({ err }, 'Login sweep failed');
      });
  };
  run();
  setInterval(run, LOGIN_SWEEP_INTERVAL_MS).unref();
}
