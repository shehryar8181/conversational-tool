/**
 * Stable realtime protocol / connection error codes.
 * Terminal codes end the connection; recoverable codes may be delivered inline.
 */
export const REALTIME_ERROR_CODES = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'ORIGIN_REJECTED',
  'UNSUPPORTED_PROTOCOL_VERSION',
  'INVALID_MESSAGE',
  'UNSUPPORTED_MESSAGE_TYPE',
  'MESSAGE_TOO_LARGE',
  'RATE_LIMITED',
  'CONNECTION_LIMIT',
  'HEARTBEAT_TIMEOUT',
  'SESSION_INVALID',
  'INTERNAL_ERROR',
] as const;

export type RealtimeErrorCode = (typeof REALTIME_ERROR_CODES)[number];

export const TERMINAL_REALTIME_ERROR_CODES: ReadonlySet<RealtimeErrorCode> = new Set([
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'ORIGIN_REJECTED',
  'UNSUPPORTED_PROTOCOL_VERSION',
  'CONNECTION_LIMIT',
  'HEARTBEAT_TIMEOUT',
  'SESSION_INVALID',
]);

export function isTerminalRealtimeError(code: RealtimeErrorCode): boolean {
  return TERMINAL_REALTIME_ERROR_CODES.has(code);
}

export function safeRealtimeErrorMessage(code: RealtimeErrorCode): string {
  switch (code) {
    case 'UNAUTHENTICATED':
      return 'Authentication is required.';
    case 'FORBIDDEN':
      return 'This account cannot use realtime connections.';
    case 'ORIGIN_REJECTED':
      return 'The connection origin is not allowed.';
    case 'UNSUPPORTED_PROTOCOL_VERSION':
      return 'Unsupported realtime protocol version.';
    case 'INVALID_MESSAGE':
      return 'The message was rejected.';
    case 'UNSUPPORTED_MESSAGE_TYPE':
      return 'Unsupported message type.';
    case 'MESSAGE_TOO_LARGE':
      return 'The message exceeds the allowed size.';
    case 'RATE_LIMITED':
      return 'Too many messages. Please slow down.';
    case 'CONNECTION_LIMIT':
      return 'Connection limit reached.';
    case 'HEARTBEAT_TIMEOUT':
      return 'The connection timed out.';
    case 'SESSION_INVALID':
      return 'The authenticated session is no longer valid.';
    case 'INTERNAL_ERROR':
      return 'A realtime connection error occurred.';
    default: {
      const _exhaustive: never = code;
      return _exhaustive;
    }
  }
}
