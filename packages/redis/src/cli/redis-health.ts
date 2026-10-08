import '../load-root-env.js';

import { assertLocalRedisUrl, loadRedisConfig } from '@project/config';

import { createRedisHandle } from '../client/factory.js';
import { checkRedisHealth } from '../health/check-redis-health.js';

async function main(): Promise<void> {
  const config = loadRedisConfig();
  assertLocalRedisUrl(config.redisUrl);

  const handle = createRedisHandle('GENERAL', config);
  try {
    await handle.connect();
    const health = await checkRedisHealth(handle.client);
    if (health.status !== 'ok') {
      console.error('[redis:health] Redis is unavailable. Try `pnpm infra:up` then retry.');
      process.exitCode = 1;
      return;
    }
    console.log(
      JSON.stringify({
        status: 'ok',
        latencyMs: health.latencyMs,
      }),
    );
  } catch {
    console.error('[redis:health] Redis is unavailable. Try `pnpm infra:up` then retry.');
    process.exitCode = 1;
  } finally {
    await handle.close();
  }
}

void main();
