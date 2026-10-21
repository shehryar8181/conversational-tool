import { z } from 'zod';

import {
  ASSISTANCE_CONVERSATION_MODES,
  ASSISTANCE_LANGUAGE_PRESETS,
  ASSISTANCE_MAX_CUSTOM_LANGUAGE_LENGTH,
  ASSISTANCE_MAX_SOURCE_QUESTION_LENGTH,
  ASSISTANCE_MAX_SOURCE_SEGMENT_IDS,
  ASSISTANCE_MAX_SUGGESTION_LENGTH,
  ASSISTANCE_RESPONSE_STYLES,
  ASSISTANCE_STATUS_PHASES,
  ASSISTANCE_TRIGGER_TYPES,
} from './assistance-constants.js';
import { ASSISTANCE_ERROR_CODES } from './assistance-error-codes.js';
import { REALTIME_MAX_STRING_LENGTH, REALTIME_PROTOCOL_VERSION } from './constants.js';

const messageIdSchema = z.string().uuid();
const timestampSchema = z.string().datetime({ offset: true });
const streamIdSchema = z.string().uuid();

const envelopeBase = {
  protocolVersion: z.literal(REALTIME_PROTOCOL_VERSION),
  messageId: messageIdSchema,
  timestamp: timestampSchema,
} as const;

const languagePreferenceSchema = z.union([
  z.enum(ASSISTANCE_LANGUAGE_PRESETS),
  z
    .string()
    .min(2)
    .max(ASSISTANCE_MAX_CUSTOM_LANGUAGE_LENGTH)
    .regex(/^[a-zA-Z][a-zA-Z0-9 _-]{1,31}$/),
]);

export const ASSISTANCE_MAX_SCREEN_CONTEXT_CHARS = 2_500;

export const assistanceConfigurePayloadSchema = z
  .object({
    streamId: streamIdSchema,
    automaticEnabled: z.boolean(),
    conversationMode: z.enum(ASSISTANCE_CONVERSATION_MODES),
    responseStyle: z.enum(ASSISTANCE_RESPONSE_STYLES),
    outputLanguage: languagePreferenceSchema,
    disclosureAcknowledged: z.boolean(),
    /**
     * Optional concise live-screen understanding summary (no image bytes).
     * Empty string clears previously stored screen context for this stream.
     */
    screenContextSummary: z
      .string()
      .max(ASSISTANCE_MAX_SCREEN_CONTEXT_CHARS)
      .optional(),
  })
  .strict();

export const assistanceRequestPayloadSchema = z
  .object({
    streamId: streamIdSchema,
    requestId: messageIdSchema,
    /**
     * Optional explicit user instruction for a manual request (M34 meeting notes, etc.).
     * When present, the server uses this as the question/request text with transcript context.
     * Ignored for automatic evaluations.
     */
    instruction: z.string().trim().min(1).max(ASSISTANCE_MAX_SOURCE_QUESTION_LENGTH).optional(),
  })
  .strict();

export const assistanceStatusPayloadSchema = z
  .object({
    streamId: streamIdSchema,
    requestId: messageIdSchema.optional(),
    phase: z.enum(ASSISTANCE_STATUS_PHASES),
  })
  .strict();

export const assistanceSuggestionPayloadSchema = z
  .object({
    streamId: streamIdSchema,
    requestId: messageIdSchema,
    suggestionId: messageIdSchema,
    sourceSegmentIds: z.array(z.string().min(1).max(128)).max(ASSISTANCE_MAX_SOURCE_SEGMENT_IDS),
    suggestedReply: z.string().min(1).max(ASSISTANCE_MAX_SUGGESTION_LENGTH),
    responseLanguage: z.string().min(2).max(ASSISTANCE_MAX_CUSTOM_LANGUAGE_LENGTH).optional(),
    triggerType: z.enum(ASSISTANCE_TRIGGER_TYPES),
    requiresPersonalization: z.boolean(),
    automatic: z.boolean(),
    /** Stable detected-question id from the answer engine (M17). */
    questionId: messageIdSchema.optional(),
    /** Finalized question text associated with the answer (M17). */
    sourceQuestionText: z.string().min(1).max(ASSISTANCE_MAX_SOURCE_QUESTION_LENGTH).optional(),
  })
  .strict();

export const assistanceSkippedPayloadSchema = z
  .object({
    streamId: streamIdSchema,
    requestId: messageIdSchema,
    triggerType: z.literal('none'),
    automatic: z.boolean(),
  })
  .strict();

export const assistanceErrorPayloadSchema = z
  .object({
    streamId: streamIdSchema.optional(),
    requestId: messageIdSchema.optional(),
    code: z.enum(ASSISTANCE_ERROR_CODES),
    message: z.string().min(1).max(REALTIME_MAX_STRING_LENGTH),
    recoverable: z.boolean(),
  })
  .strict();

export const assistanceConfigureMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('assistance.configure'),
    payload: assistanceConfigurePayloadSchema,
  })
  .strict();

export const assistanceRequestMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('assistance.request'),
    payload: assistanceRequestPayloadSchema,
  })
  .strict();

export const assistanceStatusMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('assistance.status'),
    payload: assistanceStatusPayloadSchema,
  })
  .strict();

export const assistanceSuggestionMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('assistance.suggestion'),
    payload: assistanceSuggestionPayloadSchema,
  })
  .strict();

export const assistanceSuggestionDeltaPayloadSchema = z
  .object({
    streamId: streamIdSchema,
    requestId: messageIdSchema,
    delta: z.string().min(1).max(ASSISTANCE_MAX_SUGGESTION_LENGTH),
    sequence: z.number().int().nonnegative(),
  })
  .strict();

export const assistanceSuggestionDeltaMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('assistance.suggestion_delta'),
    payload: assistanceSuggestionDeltaPayloadSchema,
  })
  .strict();

export const assistanceSkippedMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('assistance.skipped'),
    payload: assistanceSkippedPayloadSchema,
  })
  .strict();

export const assistanceErrorMessageSchema = z
  .object({
    ...envelopeBase,
    type: z.literal('assistance.error'),
    payload: assistanceErrorPayloadSchema,
  })
  .strict();

export type AssistanceConfigureMessage = z.infer<typeof assistanceConfigureMessageSchema>;
export type AssistanceRequestMessage = z.infer<typeof assistanceRequestMessageSchema>;
export type AssistanceStatusMessage = z.infer<typeof assistanceStatusMessageSchema>;
export type AssistanceSuggestionMessage = z.infer<typeof assistanceSuggestionMessageSchema>;
export type AssistanceSuggestionDeltaMessage = z.infer<
  typeof assistanceSuggestionDeltaMessageSchema
>;
export type AssistanceSkippedMessage = z.infer<typeof assistanceSkippedMessageSchema>;
export type AssistanceErrorMessage = z.infer<typeof assistanceErrorMessageSchema>;
export type AssistanceConfigurePayload = z.infer<typeof assistanceConfigurePayloadSchema>;
export type AssistanceRequestPayload = z.infer<typeof assistanceRequestPayloadSchema>;
export type AssistanceSuggestionDeltaPayload = z.infer<
  typeof assistanceSuggestionDeltaPayloadSchema
>;
