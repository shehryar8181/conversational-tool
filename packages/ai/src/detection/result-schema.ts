import { z } from 'zod';

import { ASSISTANCE_TRIGGER_TYPES } from '@project/realtime';

export const MAX_DETECTION_QUESTION_CHARS = 1_500;

export const questionDetectionModelResultSchema = z
  .object({
    shouldSuggest: z.boolean(),
    triggerType: z.enum(ASSISTANCE_TRIGGER_TYPES),
    questionText: z.string().max(MAX_DETECTION_QUESTION_CHARS),
    sourceSegmentId: z.string().min(1).max(128).optional(),
    responseLanguage: z.string().min(2).max(32).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.shouldSuggest) {
      if (value.triggerType !== 'none') {
        ctx.addIssue({
          code: 'custom',
          message: 'triggerType must be none when shouldSuggest is false',
          path: ['triggerType'],
        });
      }
      if (value.questionText.trim().length > 0) {
        ctx.addIssue({
          code: 'custom',
          message: 'questionText must be empty when shouldSuggest is false',
          path: ['questionText'],
        });
      }
      return;
    }
    if (value.triggerType === 'none') {
      ctx.addIssue({
        code: 'custom',
        message: 'triggerType cannot be none when shouldSuggest is true',
        path: ['triggerType'],
      });
    }
    if (value.questionText.trim().length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'questionText is required when shouldSuggest is true',
        path: ['questionText'],
      });
    }
  });

export type QuestionDetectionModelResult = z.infer<typeof questionDetectionModelResultSchema>;

export const QUESTION_DETECTION_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['shouldSuggest', 'triggerType', 'questionText', 'responseLanguage'],
  properties: {
    shouldSuggest: { type: 'boolean' },
    triggerType: {
      type: 'string',
      enum: [...ASSISTANCE_TRIGGER_TYPES],
    },
    questionText: { type: 'string', maxLength: MAX_DETECTION_QUESTION_CHARS },
    sourceSegmentId: { type: 'string', maxLength: 128 },
    responseLanguage: { type: 'string', maxLength: 32 },
  },
} as const;

export function normalizeDetectionResult(
  value: QuestionDetectionModelResult,
): QuestionDetectionModelResult {
  if (!value.shouldSuggest) {
    return {
      shouldSuggest: false,
      triggerType: 'none',
      questionText: '',
      responseLanguage: value.responseLanguage,
    };
  }
  return {
    ...value,
    questionText: value.questionText.trim().slice(0, MAX_DETECTION_QUESTION_CHARS),
  };
}
