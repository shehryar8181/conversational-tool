import { z } from 'zod';

import { ASSISTANCE_TRIGGER_TYPES, ASSISTANCE_UTTERANCE_COMPLETENESS } from '@project/realtime';

export const MAX_DETECTION_QUESTION_CHARS = 1_500;

/**
 * Runtime Zod schema for detection model output.
 * OpenAI strict Structured Outputs require every property key in `required`;
 * optional fields use nullable JSON Schema types and are normalized here.
 */
export const questionDetectionModelResultSchema = z
  .object({
    shouldSuggest: z.boolean(),
    triggerType: z.enum(ASSISTANCE_TRIGGER_TYPES),
    questionText: z.string().max(MAX_DETECTION_QUESTION_CHARS),
    sourceSegmentId: z.union([z.string().min(1).max(128), z.null()]),
    responseLanguage: z.union([z.string().min(2).max(32), z.null()]),
    utteranceCompleteness: z.enum(ASSISTANCE_UTTERANCE_COMPLETENESS),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.utteranceCompleteness === 'incomplete' ||
      value.utteranceCompleteness === 'ambiguous'
    ) {
      if (value.shouldSuggest) {
        ctx.addIssue({
          code: 'custom',
          message: 'shouldSuggest must be false when the utterance is incomplete or ambiguous',
          path: ['shouldSuggest'],
        });
      }
      if (value.triggerType !== 'none') {
        ctx.addIssue({
          code: 'custom',
          message: 'triggerType must be none when the utterance is incomplete or ambiguous',
          path: ['triggerType'],
        });
      }
      return;
    }

    if (value.utteranceCompleteness === 'not_eligible') {
      if (value.shouldSuggest) {
        ctx.addIssue({
          code: 'custom',
          message: 'shouldSuggest must be false when not_eligible',
          path: ['shouldSuggest'],
        });
      }
      if (value.triggerType !== 'none') {
        ctx.addIssue({
          code: 'custom',
          message: 'triggerType must be none when not_eligible',
          path: ['triggerType'],
        });
      }
      if (value.questionText.trim().length > 0) {
        ctx.addIssue({
          code: 'custom',
          message: 'questionText must be empty when not_eligible',
          path: ['questionText'],
        });
      }
      return;
    }

    // complete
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

/**
 * Strict Structured Outputs schema for Responses API.
 * Every key in `properties` must appear in `required` (OpenAI invalid_json_schema otherwise).
 */
export const QUESTION_DETECTION_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'shouldSuggest',
    'triggerType',
    'questionText',
    'sourceSegmentId',
    'responseLanguage',
    'utteranceCompleteness',
  ],
  properties: {
    shouldSuggest: { type: 'boolean' },
    triggerType: {
      type: 'string',
      enum: [...ASSISTANCE_TRIGGER_TYPES],
    },
    questionText: { type: 'string' },
    sourceSegmentId: { type: ['string', 'null'] },
    responseLanguage: { type: ['string', 'null'] },
    utteranceCompleteness: {
      type: 'string',
      enum: [...ASSISTANCE_UTTERANCE_COMPLETENESS],
    },
  },
} as const;

export function normalizeDetectionResult(value: QuestionDetectionModelResult): {
  shouldSuggest: boolean;
  triggerType: QuestionDetectionModelResult['triggerType'];
  questionText: string;
  sourceSegmentId?: string;
  responseLanguage?: string;
  utteranceCompleteness: QuestionDetectionModelResult['utteranceCompleteness'];
} {
  if (value.utteranceCompleteness === 'incomplete' || value.utteranceCompleteness === 'ambiguous') {
    return {
      shouldSuggest: false,
      triggerType: 'none',
      questionText: value.questionText.trim().slice(0, MAX_DETECTION_QUESTION_CHARS),
      sourceSegmentId: value.sourceSegmentId ?? undefined,
      responseLanguage: value.responseLanguage ?? undefined,
      utteranceCompleteness: value.utteranceCompleteness,
    };
  }
  if (!value.shouldSuggest || value.utteranceCompleteness === 'not_eligible') {
    return {
      shouldSuggest: false,
      triggerType: 'none',
      questionText: '',
      responseLanguage: value.responseLanguage ?? undefined,
      utteranceCompleteness:
        value.utteranceCompleteness === 'complete' ? 'not_eligible' : value.utteranceCompleteness,
    };
  }
  return {
    shouldSuggest: true,
    triggerType: value.triggerType,
    questionText: value.questionText.trim().slice(0, MAX_DETECTION_QUESTION_CHARS),
    sourceSegmentId: value.sourceSegmentId ?? undefined,
    responseLanguage: value.responseLanguage ?? undefined,
    utteranceCompleteness: 'complete',
  };
}
