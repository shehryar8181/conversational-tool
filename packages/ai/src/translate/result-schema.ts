import { z } from 'zod';

export const MAX_TRANSLATION_CHARS = 4_000;
export const MAX_SUGGEST_REPLY_CHARS = 4_000;
export const MAX_AMBIGUITY_NOTE_CHARS = 400;
export const MAX_EXPLANATION_CHARS = 1_500;

export const TRANSLATION_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['translatedText', 'ambiguityNote'],
  properties: {
    translatedText: { type: 'string' },
    ambiguityNote: { type: ['string', 'null'] },
  },
} as const;

export const translationModelResultSchema = z
  .object({
    translatedText: z.string().min(1).max(MAX_TRANSLATION_CHARS),
    ambiguityNote: z.string().max(MAX_AMBIGUITY_NOTE_CHARS).nullable(),
  })
  .strict();

export type TranslationModelResult = z.infer<typeof translationModelResultSchema>;

export const SUGGEST_REPLY_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['replyText', 'explanationText'],
  properties: {
    replyText: { type: 'string' },
    explanationText: { type: ['string', 'null'] },
  },
} as const;

export const suggestReplyModelResultSchema = z
  .object({
    replyText: z.string().min(1).max(MAX_SUGGEST_REPLY_CHARS),
    explanationText: z.string().max(MAX_EXPLANATION_CHARS).nullable(),
  })
  .strict();

export type SuggestReplyModelResult = z.infer<typeof suggestReplyModelResultSchema>;
