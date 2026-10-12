/**
 * M37 — canonical AI usage event (measurement only; no quotas/billing).
 */

import type { TextProviderId, TextTokenUsage } from '../provider/types.js';

/** Controlled feature categories for attribution (not free-form prompts). */
export const AI_USAGE_FEATURES = [
  'question_detection',
  'answer_generation',
  'vision_understanding',
  'screen_coding',
  'screen_debugging',
  'translation',
  'suggested_reply',
  'resume_extraction',
  'realtime_transcription',
  'unknown',
] as const;

export type AiUsageFeature = (typeof AI_USAGE_FEATURES)[number];

export const AI_USAGE_OPERATIONS = [
  'text_generation',
  'classification',
  'vision',
  'translation',
  'structured_extraction',
  'transcription',
] as const;

export type AiUsageOperation = (typeof AI_USAGE_OPERATIONS)[number];

export const AI_USAGE_OUTCOMES = [
  'succeeded',
  'failed',
  'cancelled',
  'incomplete',
] as const;

export type AiUsageOutcome = (typeof AI_USAGE_OUTCOMES)[number];

/**
 * How token/duration quantities were obtained.
 * Never treat unavailable as zero.
 */
export const AI_USAGE_MEASUREMENT_SOURCES = [
  'provider_reported',
  'provider_estimated',
  'unavailable',
] as const;

export type AiUsageMeasurementSource = (typeof AI_USAGE_MEASUREMENT_SOURCES)[number];

/** Provider ids for usage attribution (text + realtime transcription). */
export type AiUsageProviderId = TextProviderId | 'openai-realtime';

export interface ValidatedTokenUsage {
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly totalTokens?: number;
  readonly cachedInputTokens?: number;
  readonly reasoningTokens?: number;
  /** Provider-reported audio duration (ms). Never inferred from PCM length. */
  readonly audioDurationMs?: number;
  readonly measurementSource: AiUsageMeasurementSource;
}

/** Attribution established at the trusted server boundary (never client-supplied userId). */
export interface AiUsageAttribution {
  readonly userId: string;
  readonly feature: AiUsageFeature;
  readonly operation: AiUsageOperation;
  readonly deviceId?: string | null;
  readonly sessionId?: string | null;
  /** Stable correlation for the logical app request (may span multiple provider attempts). */
  readonly correlationId?: string | null;
  /** Optional M40 registry prompt key (never rendered prompt text). */
  readonly promptKey?: string | null;
  /** Optional M40 version label: "default" or published version number. */
  readonly promptVersion?: string | null;
  /** Optional M41 routing policy operation id. */
  readonly routingPolicyId?: string | null;
  /** Optional M41 routing policy revision (null for source defaults). */
  readonly routingRevision?: number | null;
}

/**
 * One actual provider attempt. Distinct attempts (retries) get distinct attemptIds.
 */
export interface AiUsageEventDraft {
  readonly attemptId: string;
  readonly correlationId: string;
  readonly userId: string;
  readonly deviceId?: string | null;
  readonly sessionId?: string | null;
  readonly feature: AiUsageFeature;
  readonly operation: AiUsageOperation;
  readonly promptKey?: string | null;
  readonly promptVersion?: string | null;
  readonly routingPolicyId?: string | null;
  readonly routingRevision?: number | null;
  readonly provider: AiUsageProviderId;
  readonly model: string;
  readonly providerRequestId?: string | null;
  readonly outcome: AiUsageOutcome;
  readonly usage: ValidatedTokenUsage;
  readonly startedAt: Date;
  readonly completedAt: Date;
}

export type AiUsageRecorder = (event: AiUsageEventDraft) => void | Promise<void>;

export function isAiUsageFeature(value: string): value is AiUsageFeature {
  return (AI_USAGE_FEATURES as readonly string[]).includes(value);
}

export function isAiUsageOperation(value: string): value is AiUsageOperation {
  return (AI_USAGE_OPERATIONS as readonly string[]).includes(value);
}

const VISION_FEATURES: ReadonlySet<AiUsageFeature> = new Set([
  'vision_understanding',
  'screen_coding',
  'screen_debugging',
]);

/** Infer finer feature from operationId conventions used by M15/M17. */
export function inferFeatureFromOperationId(
  operationId: string | undefined,
  fallback: AiUsageFeature,
): AiUsageFeature {
  if (!operationId) {
    return fallback;
  }
  if (operationId.includes(':detect')) {
    return 'question_detection';
  }
  // Screen/vision paths reuse the answer engine (`:answer`); keep ALS vision feature.
  if (operationId.includes(':answer')) {
    return VISION_FEATURES.has(fallback) ? fallback : 'answer_generation';
  }
  if (operationId.includes(':translate')) {
    return 'translation';
  }
  if (operationId.includes(':suggest') || operationId.includes(':reply')) {
    return 'suggested_reply';
  }
  if (operationId.includes(':resume')) {
    return 'resume_extraction';
  }
  if (operationId.includes(':vision') || operationId.includes(':understand')) {
    return 'vision_understanding';
  }
  if (operationId.includes(':screen-code') || operationId.includes(':coding')) {
    return 'screen_coding';
  }
  if (operationId.includes(':screen-debug') || operationId.includes(':debug')) {
    return 'screen_debugging';
  }
  if (operationId.includes(':transcribe') || operationId.includes(':transcription')) {
    return 'realtime_transcription';
  }
  return fallback;
}

export function inferOperationFromFeature(feature: AiUsageFeature): AiUsageOperation {
  switch (feature) {
    case 'question_detection':
      return 'classification';
    case 'vision_understanding':
    case 'screen_coding':
    case 'screen_debugging':
      return 'vision';
    case 'translation':
    case 'suggested_reply':
      return 'translation';
    case 'resume_extraction':
      return 'structured_extraction';
    case 'realtime_transcription':
      return 'transcription';
    case 'answer_generation':
    case 'unknown':
    default:
      return 'text_generation';
  }
}

/** Re-export for convenience — validated subset of TextTokenUsage. */
export type { TextTokenUsage };
