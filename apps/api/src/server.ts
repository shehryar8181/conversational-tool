import {
  closeSharedDatabase,
  createDatabase,
  setSharedDatabase,
  verifyDatabaseConnection,
} from '@project/db';
import { createConsoleLogger } from '@project/telemetry';

import { buildApp } from './app.js';
import { loadApiConfig } from './config/api-config.js';

async function main(): Promise<void> {
  const config = loadApiConfig();
  const logger = createConsoleLogger(config.serviceName);

  const database = createDatabase(config.database);
  setSharedDatabase(database);

  await verifyDatabaseConnection(database);

  const app = await buildApp({ config, database });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`[api] shutting down (${signal})`);
    try {
      await app.close();
      await closeSharedDatabase();
    } catch {
      // Avoid noisy stack traces during normal shutdown.
    }
    process.exit(0);
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  await app.listen({ port: config.port, host: '0.0.0.0' });
  console.log(`[api] listening on http://localhost:${config.port}`);
  logger.info('api-started', { port: config.port, environment: config.environment });
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown startup failure';
  console.error('[api] failed to start:', message);
  void closeSharedDatabase().finally(() => {
    process.exitCode = 1;
  });
});
