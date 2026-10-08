import type { Redis } from 'ioredis';

export type RedisHealthStatus = 'ok' | 'error';

export interface RedisHealthResult {
  status: RedisHealthStatus;
  latencyMs?: number;
}

/**
 * Lightweight PING-based readiness probe.
 * Never returns Redis URL, host, credentials, or stack traces.
 */
export async function checkRedisHealth(client: Redis): Promise<RedisHealthResult> {
  const started = Date.now();
  try {
    const reply = await client.ping();
    if (reply !== 'PONG') {
      return { status: 'error' };
    }
    return {
      status: 'ok',
      latencyMs: Date.now() - started,
    };
  } catch {
    return { status: 'error' };
  }
}
