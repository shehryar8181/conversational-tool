import { getOptionalEnv } from './runtime-config.js';

export interface RealtimeConfig {
  readonly path: '/api/v1/realtime';
  readonly heartbeatIntervalMs: number;
  readonly heartbeatTimeoutMs: number;
  readonly sessionRecheckIntervalMs: number;
  readonly maxConnectionsPerUser: number;
  readonly maxGlobalConnections: number;
  readonly maxMessageBytes: number;
  readonly maxMessagesPerWindow: number;
  readonly messageRateWindowMs: number;
  readonly maxProtocolViolations: number;
  readonly reconnectInitialDelayMs: number;
  readonly reconnectMaxDelayMs: number;
  readonly reconnectMaxAttempts: number;
  readonly healthyResetMs: number;
}

function parsePositiveInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} is invalid.`);
  }
  return parsed;
}

export function loadRealtimeConfig(): RealtimeConfig {
  const heartbeatIntervalMs = parsePositiveInt(
    getOptionalEnv('REALTIME_HEARTBEAT_INTERVAL_MS'),
    15_000,
    'REALTIME_HEARTBEAT_INTERVAL_MS',
  );
  const heartbeatTimeoutMs = parsePositiveInt(
    getOptionalEnv('REALTIME_HEARTBEAT_TIMEOUT_MS'),
    45_000,
    'REALTIME_HEARTBEAT_TIMEOUT_MS',
  );
  if (heartbeatTimeoutMs <= heartbeatIntervalMs) {
    throw new Error(
      'REALTIME_HEARTBEAT_TIMEOUT_MS must be greater than REALTIME_HEARTBEAT_INTERVAL_MS.',
    );
  }

  return {
    path: '/api/v1/realtime',
    heartbeatIntervalMs,
    heartbeatTimeoutMs,
    sessionRecheckIntervalMs: parsePositiveInt(
      getOptionalEnv('REALTIME_SESSION_RECHECK_INTERVAL_MS'),
      60_000,
      'REALTIME_SESSION_RECHECK_INTERVAL_MS',
    ),
    maxConnectionsPerUser: parsePositiveInt(
      getOptionalEnv('REALTIME_MAX_CONNECTIONS_PER_USER'),
      5,
      'REALTIME_MAX_CONNECTIONS_PER_USER',
    ),
    maxGlobalConnections: parsePositiveInt(
      getOptionalEnv('REALTIME_MAX_GLOBAL_CONNECTIONS'),
      1_000,
      'REALTIME_MAX_GLOBAL_CONNECTIONS',
    ),
    maxMessageBytes: parsePositiveInt(
      getOptionalEnv('REALTIME_MAX_MESSAGE_BYTES'),
      24_576,
      'REALTIME_MAX_MESSAGE_BYTES',
    ),
    maxMessagesPerWindow: parsePositiveInt(
      getOptionalEnv('REALTIME_MAX_MESSAGES_PER_WINDOW'),
      150,
      'REALTIME_MAX_MESSAGES_PER_WINDOW',
    ),
    messageRateWindowMs: parsePositiveInt(
      getOptionalEnv('REALTIME_MESSAGE_RATE_WINDOW_MS'),
      10_000,
      'REALTIME_MESSAGE_RATE_WINDOW_MS',
    ),
    maxProtocolViolations: parsePositiveInt(
      getOptionalEnv('REALTIME_MAX_PROTOCOL_VIOLATIONS'),
      5,
      'REALTIME_MAX_PROTOCOL_VIOLATIONS',
    ),
    reconnectInitialDelayMs: parsePositiveInt(
      getOptionalEnv('REALTIME_RECONNECT_INITIAL_DELAY_MS'),
      1_000,
      'REALTIME_RECONNECT_INITIAL_DELAY_MS',
    ),
    reconnectMaxDelayMs: parsePositiveInt(
      getOptionalEnv('REALTIME_RECONNECT_MAX_DELAY_MS'),
      30_000,
      'REALTIME_RECONNECT_MAX_DELAY_MS',
    ),
    reconnectMaxAttempts: parsePositiveInt(
      getOptionalEnv('REALTIME_RECONNECT_MAX_ATTEMPTS'),
      12,
      'REALTIME_RECONNECT_MAX_ATTEMPTS',
    ),
    healthyResetMs: parsePositiveInt(
      getOptionalEnv('REALTIME_HEALTHY_RESET_MS'),
      30_000,
      'REALTIME_HEALTHY_RESET_MS',
    ),
  };
}
