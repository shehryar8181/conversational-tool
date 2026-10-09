import { randomUUID } from 'node:crypto';

import { REALTIME_MAX_MESSAGE_BYTES, REALTIME_PROTOCOL_VERSION } from './constants.js';
import {
  isTerminalRealtimeError,
  safeRealtimeErrorMessage,
  type RealtimeErrorCode,
} from './error-codes.js';
import {
  clientToServerMessageSchema,
  serverToClientMessageSchema,
  type ClientToServerMessage,
  type ConnectionCloseMessage,
  type ConnectionErrorMessage,
  type ConnectionPingMessage,
  type ConnectionPongMessage,
  type ConnectionReadyMessage,
  type RealtimeMessage,
  type ServerToClientMessage,
} from './protocol.js';

export type ParseRealtimeMessageFailure = {
  readonly ok: false;
  readonly code: RealtimeErrorCode;
  readonly message: string;
};

export type ParseRealtimeMessageSuccess<T extends RealtimeMessage> = {
  readonly ok: true;
  readonly message: T;
};

export type ParseRealtimeMessageResult<T extends RealtimeMessage> =
  ParseRealtimeMessageSuccess<T> | ParseRealtimeMessageFailure;

function nowIsoTimestamp(): string {
  return new Date().toISOString();
}

function assertTextFrame(input: unknown): ParseRealtimeMessageFailure | null {
  if (typeof input !== 'string') {
    return {
      ok: false,
      code: 'UNSUPPORTED_MESSAGE_TYPE',
      message: safeRealtimeErrorMessage('UNSUPPORTED_MESSAGE_TYPE'),
    };
  }
  if (Buffer.byteLength(input, 'utf8') > REALTIME_MAX_MESSAGE_BYTES) {
    return {
      ok: false,
      code: 'MESSAGE_TOO_LARGE',
      message: safeRealtimeErrorMessage('MESSAGE_TOO_LARGE'),
    };
  }
  return null;
}

function parseJson(text: string): { ok: true; value: unknown } | ParseRealtimeMessageFailure {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return {
      ok: false,
      code: 'INVALID_MESSAGE',
      message: safeRealtimeErrorMessage('INVALID_MESSAGE'),
    };
  }
}

function mapParseFailure(value: unknown): ParseRealtimeMessageFailure {
  if (
    value &&
    typeof value === 'object' &&
    'protocolVersion' in value &&
    (value as { protocolVersion?: unknown }).protocolVersion !== REALTIME_PROTOCOL_VERSION
  ) {
    return {
      ok: false,
      code: 'UNSUPPORTED_PROTOCOL_VERSION',
      message: safeRealtimeErrorMessage('UNSUPPORTED_PROTOCOL_VERSION'),
    };
  }

  if (value && typeof value === 'object' && 'type' in value) {
    const type = (value as { type?: unknown }).type;
    if (
      typeof type === 'string' &&
      type !== 'connection.ping' &&
      type !== 'connection.close' &&
      type !== 'connection.ready' &&
      type !== 'connection.pong' &&
      type !== 'connection.error'
    ) {
      return {
        ok: false,
        code: 'UNSUPPORTED_MESSAGE_TYPE',
        message: safeRealtimeErrorMessage('UNSUPPORTED_MESSAGE_TYPE'),
      };
    }
  }

  return {
    ok: false,
    code: 'INVALID_MESSAGE',
    message: safeRealtimeErrorMessage('INVALID_MESSAGE'),
  };
}

export function parseClientToServerMessage(
  input: unknown,
): ParseRealtimeMessageResult<ClientToServerMessage> {
  const frameError = assertTextFrame(input);
  if (frameError) {
    return frameError;
  }
  const json = parseJson(input as string);
  if (!json.ok) {
    return json;
  }
  const parsed = clientToServerMessageSchema.safeParse(json.value);
  if (!parsed.success) {
    return mapParseFailure(json.value);
  }
  return { ok: true, message: parsed.data };
}

export function parseServerToClientMessage(
  input: unknown,
): ParseRealtimeMessageResult<ServerToClientMessage> {
  const frameError = assertTextFrame(input);
  if (frameError) {
    return frameError;
  }
  const json = parseJson(input as string);
  if (!json.ok) {
    return json;
  }
  const parsed = serverToClientMessageSchema.safeParse(json.value);
  if (!parsed.success) {
    return mapParseFailure(json.value);
  }
  return { ok: true, message: parsed.data };
}

export function serializeRealtimeMessage(message: RealtimeMessage): string {
  const text = JSON.stringify(message);
  if (Buffer.byteLength(text, 'utf8') > REALTIME_MAX_MESSAGE_BYTES) {
    throw new Error('Serialized realtime message exceeds the maximum size.');
  }
  return text;
}

export function createConnectionPingMessage(
  payload: ConnectionPingMessage['payload'] = {},
): ConnectionPingMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: randomUUID(),
    type: 'connection.ping',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createConnectionCloseMessage(
  payload: ConnectionCloseMessage['payload'] = {},
): ConnectionCloseMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: randomUUID(),
    type: 'connection.close',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createConnectionReadyMessage(
  payload: ConnectionReadyMessage['payload'],
): ConnectionReadyMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: randomUUID(),
    type: 'connection.ready',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createConnectionPongMessage(replyToMessageId: string): ConnectionPongMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: randomUUID(),
    type: 'connection.pong',
    timestamp: nowIsoTimestamp(),
    payload: { replyToMessageId },
  };
}

export function createConnectionErrorMessage(
  code: RealtimeErrorCode,
  options?: { message?: string; recoverable?: boolean },
): ConnectionErrorMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: randomUUID(),
    type: 'connection.error',
    timestamp: nowIsoTimestamp(),
    payload: {
      code,
      message: options?.message ?? safeRealtimeErrorMessage(code),
      recoverable: options?.recoverable ?? !isTerminalRealtimeError(code),
    },
  };
}

export function deriveRealtimeWebSocketUrl(apiOrigin: string): string {
  const parsed = new URL(apiOrigin);
  if (parsed.protocol === 'https:') {
    parsed.protocol = 'wss:';
  } else if (parsed.protocol === 'http:') {
    parsed.protocol = 'ws:';
  } else {
    throw new Error('API origin must use http or https.');
  }
  parsed.pathname = '/api/v1/realtime';
  parsed.search = '';
  parsed.hash = '';
  return parsed.toString().replace(/\/$/, '');
}
