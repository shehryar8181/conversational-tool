import { createConsoleLogger } from '@project/telemetry';

import { buildApp } from './app.js';
import { loadApiConfig } from './config/api-config.js';

async function main(): Promise<void> {
  const config = loadApiConfig();
  const logger = createConsoleLogger(config.serviceName);
  const app = await buildApp(config);

  await app.listen({ port: config.port, host: '0.0.0.0' });
  console.log(`[api] listening on http://localhost:${config.port}`);
  logger.info('api-started', { port: config.port, environment: config.environment });
}

main().catch((error: unknown) => {
  console.error('[api] failed to start', error);
  process.exitCode = 1;
});
