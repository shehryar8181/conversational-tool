import { z } from 'zod';

import { ASSISTANCE_TRIGGER_TYPES } from '@project/realtime';

/** Runtime Zod schema for model output (also used after Structured Outputs). */
export const assistanceModelResultSchema = z
  .object({
    shouldSuggest: z.boolean(),
    triggerType: z.enum(ASSISTANCE_TRIGGER_TYPES),
    suggestedReply: z.string().max(2_000),
    responseLanguage: z.string().min(2).max(32).optional(),
    requiresPersonalization: z.boolean(),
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
      if (value.suggestedReply.trim().length > 0) {
        ctx.addIssue({
          code: 'custom',
          message: 'suggestedReply must be empty when shouldSuggest is false',
          path: ['suggestedReply'],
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
    if (value.suggestedReply.trim().length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'suggestedReply is required when shouldSuggest is true',
        path: ['suggestedReply'],
      });
    }
  });

export type AssistanceModelResult = z.infer<typeof assistanceModelResultSchema>;

/** JSON Schema for OpenAI Structured Outputs (strict). */
export const ASSISTANCE_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'shouldSuggest',
    'triggerType',
    'suggestedReply',
    'responseLanguage',
    'requiresPersonalization',
  ],
  properties: {
    shouldSuggest: { type: 'boolean' },
    triggerType: {
      type: 'string',
      enum: [...ASSISTANCE_TRIGGER_TYPES],
    },
    suggestedReply: { type: 'string', maxLength: 2000 },
    responseLanguage: { type: 'string', maxLength: 32 },
    requiresPersonalization: { type: 'boolean' },
  },
} as const;

export function normalizeAssistanceResult(value: AssistanceModelResult): AssistanceModelResult {
  if (!value.shouldSuggest) {
    return {
      shouldSuggest: false,
      triggerType: 'none',
      suggestedReply: '',
      responseLanguage: value.responseLanguage,
      requiresPersonalization: false,
    };
  }
  return {
    ...value,
    suggestedReply: value.suggestedReply.trim().slice(0, 2_000),
  };
}
