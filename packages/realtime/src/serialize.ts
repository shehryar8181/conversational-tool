import {
  isRecoverableAssistanceError,
  safeAssistanceErrorMessage,
  type AssistanceErrorCode,
} from './assistance-error-codes.js';
import { REALTIME_MAX_MESSAGE_BYTES, REALTIME_PROTOCOL_VERSION } from './constants.js';
import {
  isTerminalRealtimeError,
  safeRealtimeErrorMessage,
  type RealtimeErrorCode,
} from './error-codes.js';
import {
  CLIENT_TO_SERVER_MESSAGE_TYPES,
  SERVER_TO_CLIENT_MESSAGE_TYPES,
  clientToServerMessageSchema,
  serverToClientMessageSchema,
  type AssistanceConfigureMessage,
  type AssistanceConfigurePayload,
  type AssistanceErrorMessage,
  type AssistanceRequestMessage,
  type AssistanceRequestPayload,
  type AssistanceSkippedMessage,
  type AssistanceStatusMessage,
  type AssistanceSuggestionDeltaMessage,
  type AssistanceSuggestionMessage,
  type AudioChunkMessage,
  type ClientToServerMessage,
  type ConnectionCloseMessage,
  type ConnectionErrorMessage,
  type ConnectionPingMessage,
  type ConnectionPongMessage,
  type ConnectionReadyMessage,
  type RealtimeMessage,
  type ServerToClientMessage,
  type TranscriptFinalMessage,
  type TranscriptPartialMessage,
  type TranscriptionErrorMessage,
  type TranscriptionReadyMessage,
  type TranscriptionStartMessage,
  type TranscriptionStopMessage,
  type TranscriptionStoppedMessage,
} from './protocol.js';
import {
  isRecoverableTranscriptionError,
  safeTranscriptionErrorMessage,
  type TranscriptionErrorCode,
} from './transcription-error-codes.js';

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

/** Works in Node and Electron renderer (Web Crypto). */
function createMessageId(): string {
  return globalThis.crypto.randomUUID();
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

function isKnownClientType(type: string): boolean {
  return (CLIENT_TO_SERVER_MESSAGE_TYPES as readonly string[]).includes(type);
}

function isKnownServerType(type: string): boolean {
  return (SERVER_TO_CLIENT_MESSAGE_TYPES as readonly string[]).includes(type);
}

function mapParseFailure(
  value: unknown,
  direction: 'client' | 'server',
): ParseRealtimeMessageFailure {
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
    if (typeof type === 'string') {
      const known = direction === 'client' ? isKnownClientType(type) : isKnownServerType(type);
      if (!known) {
        return {
          ok: false,
          code: 'UNSUPPORTED_MESSAGE_TYPE',
          message: safeRealtimeErrorMessage('UNSUPPORTED_MESSAGE_TYPE'),
        };
      }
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
    return mapParseFailure(json.value, 'client');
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
    return mapParseFailure(json.value, 'server');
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
    messageId: createMessageId(),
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
    messageId: createMessageId(),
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
    messageId: createMessageId(),
    type: 'connection.ready',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createConnectionPongMessage(replyToMessageId: string): ConnectionPongMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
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
    messageId: createMessageId(),
    type: 'connection.error',
    timestamp: nowIsoTimestamp(),
    payload: {
      code,
      message: options?.message ?? safeRealtimeErrorMessage(code),
      recoverable: options?.recoverable ?? !isTerminalRealtimeError(code),
    },
  };
}

export function createTranscriptionStartMessage(
  payload: TranscriptionStartMessage['payload'],
): TranscriptionStartMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'transcription.start',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createAudioChunkMessage(payload: AudioChunkMessage['payload']): AudioChunkMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'audio.chunk',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createTranscriptionStopMessage(
  payload: TranscriptionStopMessage['payload'],
): TranscriptionStopMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'transcription.stop',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createTranscriptionReadyMessage(
  payload: TranscriptionReadyMessage['payload'],
): TranscriptionReadyMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'transcription.ready',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createTranscriptPartialMessage(
  payload: TranscriptPartialMessage['payload'],
): TranscriptPartialMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'transcript.partial',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createTranscriptFinalMessage(
  payload: TranscriptFinalMessage['payload'],
): TranscriptFinalMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'transcript.final',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createTranscriptionStoppedMessage(
  payload: TranscriptionStoppedMessage['payload'],
): TranscriptionStoppedMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'transcription.stopped',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createTranscriptionErrorMessage(
  code: TranscriptionErrorCode,
  options?: {
    streamId?: string;
    message?: string;
    recoverable?: boolean;
  },
): TranscriptionErrorMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'transcription.error',
    timestamp: nowIsoTimestamp(),
    payload: {
      streamId: options?.streamId,
      code,
      message: options?.message ?? safeTranscriptionErrorMessage(code),
      recoverable: options?.recoverable ?? isRecoverableTranscriptionError(code),
    },
  };
}

export function createAssistanceConfigureMessage(
  payload: AssistanceConfigurePayload,
): AssistanceConfigureMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'assistance.configure',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createAssistanceRequestMessage(
  payload: AssistanceRequestPayload,
): AssistanceRequestMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'assistance.request',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createAssistanceStatusMessage(
  payload: AssistanceStatusMessage['payload'],
): AssistanceStatusMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'assistance.status',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createAssistanceSuggestionMessage(
  payload: AssistanceSuggestionMessage['payload'],
): AssistanceSuggestionMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'assistance.suggestion',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createAssistanceSuggestionDeltaMessage(
  payload: AssistanceSuggestionDeltaMessage['payload'],
): AssistanceSuggestionDeltaMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'assistance.suggestion_delta',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createAssistanceSkippedMessage(
  payload: AssistanceSkippedMessage['payload'],
): AssistanceSkippedMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'assistance.skipped',
    timestamp: nowIsoTimestamp(),
    payload,
  };
}

export function createAssistanceErrorMessage(
  code: AssistanceErrorCode,
  options?: {
    streamId?: string;
    requestId?: string;
    message?: string;
    recoverable?: boolean;
  },
): AssistanceErrorMessage {
  return {
    protocolVersion: REALTIME_PROTOCOL_VERSION,
    messageId: createMessageId(),
    type: 'assistance.error',
    timestamp: nowIsoTimestamp(),
    payload: {
      streamId: options?.streamId,
      requestId: options?.requestId,
      code,
      message: options?.message ?? safeAssistanceErrorMessage(code),
      recoverable: options?.recoverable ?? isRecoverableAssistanceError(code),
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

/** Decode and size-check a base64 PCM payload without logging contents. */
export function decodeAudioBase64(
  audioBase64: string,
  maxBytes: number,
): { ok: true; bytes: Buffer } | { ok: false; code: 'TRANSCRIPTION_AUDIO_TOO_LARGE' | 'INVALID' } {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(audioBase64)) {
    return { ok: false, code: 'INVALID' };
  }
  let bytes: Buffer;
  try {
    bytes = Buffer.from(audioBase64, 'base64');
  } catch {
    return { ok: false, code: 'INVALID' };
  }
  if (bytes.length === 0) {
    return { ok: false, code: 'INVALID' };
  }
  if (bytes.length > maxBytes) {
    return { ok: false, code: 'TRANSCRIPTION_AUDIO_TOO_LARGE' };
  }
  return { ok: true, bytes };
}
