import { z } from 'zod';

const languageTagSchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .refine((value) => value.toLowerCase() !== 'auto' && value.toLowerCase() !== 'same', {
    message: 'A concrete language tag is required.',
  });

export const languageBarrierTranslateIpcRequestSchema = z
  .object({
    requestId: z.string().uuid(),
    sourceText: z.string().trim().min(1).max(1_500),
    sourceLanguage: z.string().trim().min(2).max(64).nullable().optional(),
    targetLanguage: languageTagSchema,
    formality: z.enum(['neutral', 'formal', 'informal']).optional(),
    conversationSessionId: z.string().uuid().optional(),
    sourceSegmentId: z.string().min(1).max(128).optional(),
  })
  .strict();

export type LanguageBarrierTranslateIpcRequest = z.infer<
  typeof languageBarrierTranslateIpcRequestSchema
>;

export const languageBarrierSuggestReplyIpcRequestSchema = z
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

export type LanguageBarrierSuggestReplyIpcRequest = z.infer<
  typeof languageBarrierSuggestReplyIpcRequestSchema
>;
