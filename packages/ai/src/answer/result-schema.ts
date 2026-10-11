import { z } from 'zod';

/** Ceiling for a single validated answer (complex architecture answers need headroom). */
export const MAX_ANSWER_CHARS = 4_000;

export const answerModelResultSchema = z
  .object({
    answerText: z.string().min(1).max(MAX_ANSWER_CHARS),
    responseLanguage: z.union([z.string().min(2).max(32), z.null()]),
    requiresPersonalization: z.boolean(),
  })
  .strict();

export type AnswerModelResult = z.infer<typeof answerModelResultSchema>;

/** Strict Structured Outputs schema — all properties listed in `required`. */
export const ANSWER_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['answerText', 'responseLanguage', 'requiresPersonalization'],
  properties: {
    answerText: { type: 'string' },
    responseLanguage: { type: ['string', 'null'] },
    requiresPersonalization: { type: 'boolean' },
  },
} as const;

export function normalizeAnswerResult(value: AnswerModelResult): {
  answerText: string;
  responseLanguage?: string;
  requiresPersonalization: boolean;
} {
  return {
    answerText: value.answerText.trim().slice(0, MAX_ANSWER_CHARS),
    responseLanguage: value.responseLanguage ?? undefined,
    requiresPersonalization: value.requiresPersonalization,
  };
}
