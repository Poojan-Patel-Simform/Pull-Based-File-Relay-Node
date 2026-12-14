import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './core/db.js';
import { logger } from './core/logger.js';
import { startLoginSweep } from './modules/auth/services/auth.sweep.js';
import { state } from './modules/health/health.routes.js';
import { closeRealtime, initRealtime } from './realtime/server.js';

const app = createApp();

const server = app.listen(env.PORT, env.HOST, () => {
  logger.info({ host: env.HOST, port: env.PORT, env: env.NODE_ENV }, 'Server listening');
});

initRealtime(server);
startLoginSweep();

let shuttingDown = false;

function shutdown(reason: string, exitCode = 0): void {
  if (shuttingDown) return;
  shuttingDown = true;
  state.shuttingDown = true;
  logger.info({ reason }, 'Shutting down');

  const timer = setTimeout(() => {
    logger.error('Shutdown timed out, forcing exit');
    process.exit(1);
  }, env.SHUTDOWN_TIMEOUT_MS);
  timer.unref();

  closeRealtime();
  server.close((err) => {
    if (err) {
      logger.error({ err }, 'Error while closing server');
      process.exit(1);
    }
    prisma
      .$disconnect()
      .catch((e: unknown) => {
        logger.error({ err: e }, 'Error while disconnecting database');
      })
      .finally(() => {
        logger.info('Shutdown complete');
        process.exit(exitCode);
      });
  });
  server.closeIdleConnections();
}

process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  shutdown('SIGINT');
});
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'Unhandled rejection');
  shutdown('unhandledRejection', 1);
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  shutdown('uncaughtException', 1);
});
