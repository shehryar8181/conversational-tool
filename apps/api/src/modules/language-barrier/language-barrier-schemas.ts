import { z } from 'zod';

const languageTagSchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .refine((value) => value.toLowerCase() !== 'auto' && value.toLowerCase() !== 'same', {
    message: 'A concrete language tag is required.',
  });

export const languageBarrierTranslateRequestSchema = z
  .object({
    requestId: z.string().uuid(),
    sourceText: z.string().trim().min(1).max(1_500),
    sourceLanguage: z.string().trim().min(2).max(64).nullable().optional(),
    targetLanguage: languageTagSchema,
    formality: z.enum(['neutral', 'formal', 'informal']).optional(),
    /** Desktop conversation session id for correlation only (not persisted). */
    conversationSessionId: z.string().uuid().optional(),
    sourceSegmentId: z.string().min(1).max(128).optional(),
  })
  .strict();

export type LanguageBarrierTranslateRequest = z.infer<
  typeof languageBarrierTranslateRequestSchema
>;

export const languageBarrierTranslateResponseSchema = z
  .object({
    requestId: z.string().uuid(),
    translationId: z.string().uuid(),
    originalText: z.string().min(1).max(1_500),
    translatedText: z.string().min(1).max(4_000),
    sourceLanguage: z.string().nullable(),
    targetLanguage: z.string(),
    ambiguityNote: z.string().max(400).nullable(),
    status: z.enum(['completed', 'skipped_same_language']),
  })
  .strict();

export type LanguageBarrierTranslateResponse = z.infer<
  typeof languageBarrierTranslateResponseSchema
>;

export const languageBarrierSuggestReplyRequestSchema = z
  .object({
    requestId: z.string().uuid(),
    originalUtterance: z.string().trim().min(1).max(1_500),
    translatedUtterance: z.string().trim().min(1).max(4_000).nullable().optional(),
    userInstruction: z.string().trim().min(1).max(1_500),
    replyLanguage: languageTagSchema,
    explanationLanguage: languageTagSchema.nullable().optional(),
    conversationSessionId: z.string().uuid().optional(),
    sourceSegmentId: z.string().min(1).max(128).optional(),
  })
  .strict();

export type LanguageBarrierSuggestReplyRequest = z.infer<
  typeof languageBarrierSuggestReplyRequestSchema
>;

export const languageBarrierSuggestReplyResponseSchema = z
  .object({
    requestId: z.string().uuid(),
    suggestionId: z.string().uuid(),
    replyText: z.string().min(1).max(4_000),
    explanationText: z.string().max(1_500).nullable(),
    replyLanguage: z.string(),
    status: z.literal('completed'),
  })
  .strict();

export type LanguageBarrierSuggestReplyResponse = z.infer<
  typeof languageBarrierSuggestReplyResponseSchema
>;
