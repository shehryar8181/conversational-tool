import { z } from 'zod';

/**
 * Durable retry for AI usage metering persistence (M37).
 * Payload is sanitized measurement metadata only — never prompts or transcripts.
 */
export const USAGE_PERSIST_JOB = 'usage.persist' as const;

const tokenField = z.number().int().nonnegative().max(10_000_000).optional();

export const usagePersistPayloadSchema = z
  .object({
    attemptId: z.string().uuid(),
    correlationId: z.string().min(1).max(128),
    userId: z.string().uuid(),
    deviceId: z.string().uuid().nullable().optional(),
    sessionId: z.string().uuid().nullable().optional(),
    feature: z.string().min(1).max(64),
    operation: z.string().min(1).max(64),
    promptKey: z.string().min(1).max(96).nullable().optional(),
    promptVersion: z.string().min(1).max(32).nullable().optional(),
    routingPolicyId: z.string().min(1).max(96).nullable().optional(),
    routingRevision: z.number().int().positive().nullable().optional(),
    provider: z.string().min(1).max(64),
    model: z.string().min(1).max(128),
    providerRequestId: z.string().max(191).nullable().optional(),
    outcome: z.string().min(1).max(32),
    measurementSource: z.string().min(1).max(32),
    inputTokens: tokenField.nullish(),
    outputTokens: tokenField.nullish(),
    totalTokens: tokenField.nullish(),
    cachedInputTokens: tokenField.nullish(),
    reasoningTokens: tokenField.nullish(),
    audioDurationMs: tokenField.nullish(),
    startedAt: z.string().datetime(),
    completedAt: z.string().datetime(),
  })
  .strict();

export const usagePersistResultSchema = z.object({
  created: z.boolean(),
  attemptId: z.string().uuid(),
});

export type UsagePersistPayload = z.infer<typeof usagePersistPayloadSchema>;
export type UsagePersistResult = z.infer<typeof usagePersistResultSchema>;
