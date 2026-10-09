import { z } from 'zod';

import { REALTIME_MAX_STRING_LENGTH, REALTIME_PROTOCOL_VERSION } from './constants.js';
import { REALTIME_ERROR_CODES } from './error-codes.js';

const messageIdSchema = z
  .string()
  .uuid()
  .describe('Client- or server-generated UUID for the message.');

/** ISO-8601 timestamps only (consistent representation). */
const timestampSchema = z.string().datetime({ offset: true });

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

export const clientToServerMessageSchema = z.discriminatedUnion('type', [
  connectionPingMessageSchema,
  connectionCloseMessageSchema,
]);

export const serverToClientMessageSchema = z.discriminatedUnion('type', [
  connectionReadyMessageSchema,
  connectionPongMessageSchema,
  connectionErrorMessageSchema,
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
export type ClientToServerMessage = z.infer<typeof clientToServerMessageSchema>;
export type ServerToClientMessage = z.infer<typeof serverToClientMessageSchema>;
export type RealtimeMessage = z.infer<typeof realtimeMessageSchema>;

export type ClientToServerMessageType = ClientToServerMessage['type'];
export type ServerToClientMessageType = ServerToClientMessage['type'];
export type RealtimeMessageType = RealtimeMessage['type'];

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
