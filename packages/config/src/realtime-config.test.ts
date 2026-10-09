import { afterEach, describe, expect, it } from 'vitest';

import { loadRealtimeConfig } from './realtime-config.js';

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL };
});

describe('loadRealtimeConfig', () => {
  it('loads safe defaults', () => {
    delete process.env.REALTIME_HEARTBEAT_INTERVAL_MS;
    delete process.env.REALTIME_HEARTBEAT_TIMEOUT_MS;
    const config = loadRealtimeConfig();
    expect(config.path).toBe('/api/v1/realtime');
    expect(config.heartbeatIntervalMs).toBe(15_000);
    expect(config.heartbeatTimeoutMs).toBe(45_000);
    expect(config.maxConnectionsPerUser).toBe(5);
  });

  it('rejects heartbeat timeout <= interval', () => {
    process.env.REALTIME_HEARTBEAT_INTERVAL_MS = '20000';
    process.env.REALTIME_HEARTBEAT_TIMEOUT_MS = '10000';
    expect(() => loadRealtimeConfig()).toThrow(/greater than/i);
  });
});
