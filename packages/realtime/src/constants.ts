/** Initial negotiated application protocol version. */
export const REALTIME_PROTOCOL_VERSION = 1 as const;

/** WebSocket path under the versioned API prefix. */
export const REALTIME_PATH = '/api/v1/realtime' as const;

/**
 * Maximum serialized JSON text frame size (bytes).
 * Sized for ~100 ms mono PCM16 @ 24 kHz audio.chunk envelopes (M14).
 */
export const REALTIME_MAX_MESSAGE_BYTES = 24_576;

/** Maximum UTF-16 code units for string fields that are not opaque IDs. */
export const REALTIME_MAX_STRING_LENGTH = 256;

/** Maximum allowed protocol violations before the server closes the socket. */
export const REALTIME_DEFAULT_MAX_PROTOCOL_VIOLATIONS = 5;

export const REALTIME_CLOSE_CODES = {
  NORMAL: 1000,
  GOING_AWAY: 1001,
  PROTOCOL_ERROR: 1002,
  UNSUPPORTED_DATA: 1003,
  POLICY_VIOLATION: 1008,
  MESSAGE_TOO_BIG: 1009,
  INTERNAL_ERROR: 1011,
  UNAUTHORIZED: 4401,
  FORBIDDEN: 4403,
  RATE_LIMITED: 4429,
} as const;

export type RealtimeCloseCode = (typeof REALTIME_CLOSE_CODES)[keyof typeof REALTIME_CLOSE_CODES];
