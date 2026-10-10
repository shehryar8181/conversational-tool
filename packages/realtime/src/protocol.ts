import { z } from 'zod';

import {
  TRANSCRIPTION_AUDIO_ENCODING,
  TRANSCRIPTION_CHANNEL_COUNT,
  TRANSCRIPTION_MAX_AUDIO_BASE64_LENGTH,
  TRANSCRIPTION_MAX_TEXT_LENGTH,
  TRANSCRIPTION_SAMPLE_RATE_HZ,
} from './audio-constants.js';
import { REALTIME_MAX_STRING_LENGTH, REALTIME_PROTOCOL_VERSION } from './constants.js';
import {
  assistanceConfigureMessageSchema,
  assistanceErrorMessageSchema,
  assistanceRequestMessageSchema,
  assistanceSkippedMessageSchema,
  assistanceStatusMessageSchema,
  assistanceSuggestionDeltaMessageSchema,
  assistanceSuggestionMessageSchema,
} from './assistance-protocol.js';
import { REALTIME_ERROR_CODES } from './error-codes.js';
import { TRANSCRIPTION_ERROR_CODES } from './transcription-error-codes.js';

export {
  assistanceConfigureMessageSchema,
  assistanceConfigurePayloadSchema,
  assistanceErrorMessageSchema,
  assistanceErrorPayloadSchema,
  assistanceRequestMessageSchema,
  assistanceRequestPayloadSchema,
  assistanceSkippedMessageSchema,
  assistanceSkippedPayloadSchema,
  assistanceStatusMessageSchema,
  assistanceStatusPayloadSchema,
  assistanceSuggestionDeltaMessageSchema,
  assistanceSuggestionDeltaPayloadSchema,
  assistanceSuggestionMessageSchema,
  assistanceSuggestionPayloadSchema,
  type AssistanceConfigureMessage,
  type AssistanceConfigurePayload,
  type AssistanceErrorMessage,
  type AssistanceRequestMessage,
  type AssistanceRequestPayload,
  type AssistanceSkippedMessage,
  type AssistanceStatusMessage,
  type AssistanceSuggestionDeltaMessage,
  type AssistanceSuggestionDeltaPayload,
  type AssistanceSuggestionMessage,
} from './assistance-protocol.js';

const messageIdSchema = z
  .string()
  .uuid()
  .describe('Client- or server-generated UUID for the message.');

/** ISO-8601 timestamps only (consistent representation). */
const timestampSchema = z.string().datetime({ offset: true });

const streamIdSchema = z.string().uuid();

/** Optional BCP-47 / ISO 639 language hint (provider-validated further on the server). */
const languageHintSchema = z
  .string()
  .min(2)
  .max(16)
  .regex(/^[a-z]{2,3}(-[a-zA-Z0-9]{2,8})?$/);

const audioFormatSchema = z
  .object({
    encoding: z.literal(TRANSCRIPTION_AUDIO_ENCODING),
    sampleRateHz: z.literal(TRANSCRIPTION_SAMPLE_RATE_HZ),
    channelCount: z.literal(TRANSCRIPTION_CHANNEL_COUNT),
  })
  .strict();

const connectionPingPayloadSchema = z
  .object({
    /** Optional opaque client nonce; keep small. */
    nonce: z.string().max(64).optional(),
  })
  .strict();

const connectionClosePayloadSchema = z
  .object({
    reason: z.string().max(REALTIME_MAX_STRING_LENGTH).optional(),
  })
  .strict();

const connectionReadyPayloadSchema = z
  .object({
    connectionId: z.string().uuid(),
    protocolVersion: z.literal(REALTIME_PROTOCOL_VERSION),
  })
  .strict();

const connectionPongPayloadSchema = z
  .object({
    /** Echo of the ping messageId for correlation. */
    replyToMessageId: messageIdSchema,
  })
  .strict();

const connectionErrorPayloadSchema = z
  .object({
    code: z.enum(REALTIME_ERROR_CODES),
    message: z.string().min(1).max(REALTIME_MAX_STRING_LENGTH),
    recoverable: z.boolean(),
  })
  .strict();

const transcriptionStartPayloadSchema = z
  .object({
    streamId: streamIdSchema,
    audioFormat: audioFormatSchema,
    languageHint: languageHintSchema.optional(),
  })
  .strict();

const audioChunkPayloadSchema = z
  .object({
    streamId: streamIdSchema,
    sequence: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    encoding: z.literal(TRANSCRIPTION_AUDIO_ENCODING),
    sampleRateHz: z.literal(TRANSCRIPTION_SAMPLE_RATE_HZ),
    channelCount: z.literal(TRANSCRIPTION_CHANNEL_COUNT),
    audioBase64: z
      .string()
      .min(1)
      .max(TRANSCRIPTION_MAX_AUDIO_BASE64_LENGTH)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  })
  .strict();

const transcriptionStopPayloadSchema = z
  .object({
    streamId: streamIdSchema,
    requestId: messageIdSchema,
  })
  .strict();

const transcriptionReadyPayloadSchema = z
  .object({
    streamId: streamIdSchema,
    connectionId: z.string().uuid(),
    audioFormat: audioFormatSchema,
  })
  .strict();

const transcriptPartialPayloadSchema = z
  .object({
    streamId: streamIdSchema,
    segmentId: z.string().min(1).max(128),
    revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    text: z.string().min(0).max(TRANSCRIPTION_MAX_TEXT_LENGTH),
    language: z.string().min(2).max(16).optional(),
    startedAtMs: z.number().int().nonnegative().optional(),
  })
  .strict();

const transcriptFinalPayloadSchema = z
  .object({
    streamId: streamIdSchema,
    segmentId: z.string().min(1).max(128),
    revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    text: z.string().min(0).max(TRANSCRIPTION_MAX_TEXT_LENGTH),
    language: z.string().min(2).max(16).optional(),
    startedAtMs: z.number().int().nonnegative().optional(),
    endedAtMs: z.number().int().nonnegative().optional(),
  })
  .strict();

const transcriptionStoppedPayloadSchema = z
  .object({
    streamId: streamIdSchema,
    requestId: messageIdSchema.optional(),
    reason: z.enum(['client-stop', 'duration-limit', 'session-invalid', 'shutdown', 'error']),
    incomplete: z.boolean(),
  })
  .strict();

const transcriptionErrorPayloadSchema = z
  .object({
    streamId: streamIdSchema.optional(),
    code: z.enum(TRANSCRIPTION_ERROR_CODES),
    message: z.string().min(1).max(REALTIME_MAX_STRING_LENGTH),
    recoverable: z.boolean(),
  })
  .strict();

const envelopeBase = {
  protocolVersion: z.literal(REALTIME_PROTOCOL_VERSION),
  messageId: messageIdSchema,
  timestamp: timestampSchema,
} as const;

export const connectionPingMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('connection.ping'),
    payload: connectionPingPayloadSchema,
  })
  .strict();

export const connectionCloseMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('connection.close'),
    payload: connectionClosePayloadSchema,
  })
  .strict();

export const connectionReadyMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('connection.ready'),
    payload: connectionReadyPayloadSchema,
  })
  .strict();

export const connectionPongMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('connection.pong'),
    payload: connectionPongPayloadSchema,
  })
  .strict();

export const connectionErrorMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('connection.error'),
    payload: connectionErrorPayloadSchema,
  })
  .strict();

export const transcriptionStartMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('transcription.start'),
    payload: transcriptionStartPayloadSchema,
  })
  .strict();

export const audioChunkMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('audio.chunk'),
    payload: audioChunkPayloadSchema,
  })
  .strict();

export const transcriptionStopMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('transcription.stop'),
    payload: transcriptionStopPayloadSchema,
  })
  .strict();

export const transcriptionReadyMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('transcription.ready'),
    payload: transcriptionReadyPayloadSchema,
  })
  .strict();

export const transcriptPartialMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('transcript.partial'),
    payload: transcriptPartialPayloadSchema,
  })
  .strict();

export const transcriptFinalMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('transcript.final'),
    payload: transcriptFinalPayloadSchema,
  })
  .strict();

export const transcriptionStoppedMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('transcription.stopped'),
    payload: transcriptionStoppedPayloadSchema,
  })
  .strict();

export const transcriptionErrorMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('transcription.error'),
    payload: transcriptionErrorPayloadSchema,
  })
  .strict();

export const clientToServerMessageSchema = z.discriminatedUnion('type', [
  connectionPingMessageSchema,
  connectionCloseMessageSchema,
  transcriptionStartMessageSchema,
  audioChunkMessageSchema,
  transcriptionStopMessageSchema,
  assistanceConfigureMessageSchema,
  assistanceRequestMessageSchema,
]);

export const serverToClientMessageSchema = z.discriminatedUnion('type', [
  connectionReadyMessageSchema,
  connectionPongMessageSchema,
  connectionErrorMessageSchema,
  transcriptionReadyMessageSchema,
  transcriptPartialMessageSchema,
  transcriptFinalMessageSchema,
  transcriptionStoppedMessageSchema,
  transcriptionErrorMessageSchema,
  assistanceStatusMessageSchema,
  assistanceSuggestionMessageSchema,
  assistanceSuggestionDeltaMessageSchema,
  assistanceSkippedMessageSchema,
  assistanceErrorMessageSchema,
]);

export const realtimeMessageSchema = z.union([
  clientToServerMessageSchema,
  serverToClientMessageSchema,
]);

export type ConnectionPingMessage = z.infer<typeof connectionPingMessageSchema>;
export type ConnectionCloseMessage = z.infer<typeof connectionCloseMessageSchema>;
export type ConnectionReadyMessage = z.infer<typeof connectionReadyMessageSchema>;
export type ConnectionPongMessage = z.infer<typeof connectionPongMessageSchema>;
export type ConnectionErrorMessage = z.infer<typeof connectionErrorMessageSchema>;
export type TranscriptionStartMessage = z.infer<typeof transcriptionStartMessageSchema>;
export type AudioChunkMessage = z.infer<typeof audioChunkMessageSchema>;
export type TranscriptionStopMessage = z.infer<typeof transcriptionStopMessageSchema>;
export type TranscriptionReadyMessage = z.infer<typeof transcriptionReadyMessageSchema>;
export type TranscriptPartialMessage = z.infer<typeof transcriptPartialMessageSchema>;
export type TranscriptFinalMessage = z.infer<typeof transcriptFinalMessageSchema>;
export type TranscriptionStoppedMessage = z.infer<typeof transcriptionStoppedMessageSchema>;
export type TranscriptionErrorMessage = z.infer<typeof transcriptionErrorMessageSchema>;
export type ClientToServerMessage = z.infer<typeof clientToServerMessageSchema>;
export type ServerToClientMessage = z.infer<typeof serverToClientMessageSchema>;
export type RealtimeMessage = z.infer<typeof realtimeMessageSchema>;

export type ClientToServerMessageType = ClientToServerMessage['type'];
export type ServerToClientMessageType = ServerToClientMessage['type'];
export type RealtimeMessageType = RealtimeMessage['type'];

export type TranscriptionAudioFormat = z.infer<typeof audioFormatSchema>;

export const CLIENT_TO_SERVER_MESSAGE_TYPES = [
  'connection.ping',
  'connection.close',
  'transcription.start',
  'audio.chunk',
  'transcription.stop',
  'assistance.configure',
  'assistance.request',
] as const satisfies readonly ClientToServerMessageType[];

export const SERVER_TO_CLIENT_MESSAGE_TYPES = [
  'connection.ready',
  'connection.pong',
  'connection.error',
  'transcription.ready',
  'transcript.partial',
  'transcript.final',
  'transcription.stopped',
  'transcription.error',
  'assistance.status',
  'assistance.suggestion',
  'assistance.suggestion_delta',
  'assistance.skipped',
  'assistance.error',
] as const satisfies readonly ServerToClientMessageType[];

/**
 * @deprecated Placeholder M1 contracts — use the versioned protocol schemas instead.
 */
export type RealtimeEventType = 'session.started' | 'session.ended' | 'heartbeat';

/**
 * @deprecated Placeholder M1 contracts — use RealtimeMessage instead.
 */
export interface RealtimeEvent<TPayload = unknown> {
  type: RealtimeEventType;
  occurredAt: string;
  payload: TPayload;
}

/**
 * @deprecated Placeholder M1 contracts.
 */
export interface HeartbeatPayload {
  clientId: string;
}
