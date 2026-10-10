import { z } from 'zod';

export const MAX_ANSWER_CHARS = 2_000;

export const answerModelResultSchema = z
  .object({
    answerText: z.string().min(1).max(MAX_ANSWER_CHARS),
    responseLanguage: z.string().min(2).max(32).optional(),
    requiresPersonalization: z.boolean(),
  })
  .strict();

export type AnswerModelResult = z.infer<typeof answerModelResultSchema>;

export const ANSWER_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['answerText', 'responseLanguage', 'requiresPersonalization'],
  properties: {
    answerText: { type: 'string', maxLength: MAX_ANSWER_CHARS },
    responseLanguage: { type: 'string', maxLength: 32 },
    requiresPersonalization: { type: 'boolean' },
  },
} as const;

export function normalizeAnswerResult(value: AnswerModelResult): AnswerModelResult {
  return {
    answerText: value.answerText.trim().slice(0, MAX_ANSWER_CHARS),
    responseLanguage: value.responseLanguage,
    requiresPersonalization: value.requiresPersonalization,
  };
}
