import { describe, expect, it, vi } from 'vitest';

import type { RealtimeConfig } from '@project/config';

import { RealtimeConnectionRegistry } from './connection-registry.js';

function config(overrides?: Partial<RealtimeConfig>): RealtimeConfig {
  return {
    path: '/api/v1/realtime',
    heartbeatIntervalMs: 15_000,
    heartbeatTimeoutMs: 45_000,
    sessionRecheckIntervalMs: 60_000,
    maxConnectionsPerUser: 2,
    maxGlobalConnections: 3,
    maxMessageBytes: 8_192,
    maxMessagesPerWindow: 3,
    messageRateWindowMs: 10_000,
    maxProtocolViolations: 5,
    reconnectInitialDelayMs: 1_000,
    reconnectMaxDelayMs: 30_000,
    reconnectMaxAttempts: 12,
    healthyResetMs: 30_000,
    ...overrides,
  };
}

function fakeSocket(): { close: ReturnType<typeof vi.fn> } {
  return { close: vi.fn() };
}

describe('RealtimeConnectionRegistry', () => {
  it('enforces per-user and global limits', () => {
    const registry = new RealtimeConnectionRegistry(config());
    expect(registry.canAccept('u1').ok).toBe(true);
    registry.register({ userId: 'u1', sessionId: 's1', socket: fakeSocket() as never });
    registry.register({ userId: 'u1', sessionId: 's1', socket: fakeSocket() as never });
    expect(registry.canAccept('u1')).toEqual({ ok: false, reason: 'USER_LIMIT' });

    registry.register({ userId: 'u2', sessionId: 's2', socket: fakeSocket() as never });
    expect(registry.canAccept('u3')).toEqual({ ok: false, reason: 'GLOBAL_LIMIT' });
  });

  it('cleans up idempotently and rate-limits messages', () => {
    const registry = new RealtimeConnectionRegistry(config());
    const entry = registry.register({
      userId: 'u1',
      sessionId: 's1',
      socket: fakeSocket() as never,
    });
    expect(registry.recordMessage(entry.connectionId, 1_000)).toBe(true);
    expect(registry.recordMessage(entry.connectionId, 1_001)).toBe(true);
    expect(registry.recordMessage(entry.connectionId, 1_002)).toBe(true);
    expect(registry.recordMessage(entry.connectionId, 1_003)).toBe(false);

    expect(registry.cleanup(entry.connectionId)).toBe(true);
    expect(registry.cleanup(entry.connectionId)).toBe(false);
    expect(registry.size).toBe(0);
  });
});
