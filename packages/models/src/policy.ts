import { z } from 'zod';

import {
  modelSatisfiesRequirements,
  mergeCapabilityRequirements,
  type ModelCapabilityRequirements,
} from './capabilities.js';
import type { ModelCatalog } from './catalog.js';
import { internalModelIdSchema, type InternalModelId } from './catalog.js';
import {
  MODEL_ROUTING_OPERATIONS,
  modelRoutingOperationSchema,
  type ModelRoutingOperation,
} from './operations.js';

export const routingPolicyOverrideSchema = z.object({
  operation: modelRoutingOperationSchema,
  primaryModelId: internalModelIdSchema,
  fallbackModelIds: z.array(internalModelIdSchema).max(8),
  allowFallback: z.boolean(),
  revision: z.number().int().positive().optional(),
});

export type RoutingPolicyOverrideInput = z.infer<typeof routingPolicyOverrideSchema>;

export interface RoutingPolicy {
  readonly operation: ModelRoutingOperation;
  readonly primaryModelId: InternalModelId;
  readonly fallbackModelIds: readonly InternalModelId[];
  readonly allowFallback: boolean;
  /** Source of the effective policy. */
  readonly source: 'default' | 'override';
  /** Override revision when source is override; null for defaults. */
  readonly revision: number | null;
}

export type RoutingPolicyErrorCode =
  | 'unknown_operation'
  | 'unknown_model'
  | 'incompatible_model'
  | 'model_unavailable'
  | 'duplicate_fallback'
  | 'invalid_policy'
  | 'conflicting_policy';

export class RoutingPolicyError extends Error {
  readonly code: RoutingPolicyErrorCode;

  constructor(code: RoutingPolicyErrorCode, message: string) {
    super(message);
    this.name = 'RoutingPolicyError';
    this.code = code;
  }
}

/**
 * Source-controlled defaults preserve established OPENAI_MODEL / VISION / TRANSCRIPTION behavior.
 */
export const DEFAULT_ROUTING_POLICIES: Readonly<
  Record<ModelRoutingOperation, Omit<RoutingPolicy, 'source' | 'revision'>>
> = {
  question_detection: {
    operation: 'question_detection',
    primaryModelId: 'openai.text.default',
    fallbackModelIds: [],
    allowFallback: true,
  },
  answer_generation: {
    operation: 'answer_generation',
    primaryModelId: 'openai.text.default',
    fallbackModelIds: [],
    allowFallback: true,
  },
  vision_understanding: {
    operation: 'vision_understanding',
    primaryModelId: 'openai.vision.default',
    fallbackModelIds: [],
    allowFallback: true,
  },
  screen_coding: {
    operation: 'screen_coding',
    primaryModelId: 'openai.vision.default',
    fallbackModelIds: [],
    allowFallback: true,
  },
  screen_debugging: {
    operation: 'screen_debugging',
    primaryModelId: 'openai.vision.default',
    fallbackModelIds: [],
    allowFallback: true,
  },
  translation: {
    operation: 'translation',
    primaryModelId: 'openai.text.default',
    fallbackModelIds: [],
    allowFallback: true,
  },
  suggested_reply: {
    operation: 'suggested_reply',
    primaryModelId: 'openai.text.default',
    fallbackModelIds: [],
    allowFallback: true,
  },
  resume_extraction: {
    operation: 'resume_extraction',
    primaryModelId: 'openai.text.default',
    fallbackModelIds: [],
    allowFallback: true,
  },
  realtime_transcription: {
    operation: 'realtime_transcription',
    primaryModelId: 'openai.transcription.default',
    fallbackModelIds: [],
    /** Mid-session provider swap is unsupported — no automatic fallback. */
    allowFallback: false,
  },
};

export function getDefaultRoutingPolicy(operation: ModelRoutingOperation): RoutingPolicy {
  const base = DEFAULT_ROUTING_POLICIES[operation];
  return {
    ...base,
    source: 'default',
    revision: null,
  };
}

export function listDefaultRoutingPolicies(): readonly RoutingPolicy[] {
  return MODEL_ROUTING_OPERATIONS.map((operation) => getDefaultRoutingPolicy(operation));
}

/**
 * Validates a candidate policy against the catalog and operation capability contract.
 * Does not require a live provider request.
 */
export function validateRoutingPolicy(
  catalog: ModelCatalog,
  input: RoutingPolicyOverrideInput,
  extraRequirements?: ModelCapabilityRequirements,
): RoutingPolicy {
  const parsed = routingPolicyOverrideSchema.parse(input);
  const requirements = mergeCapabilityRequirements(parsed.operation, extraRequirements);

  const seen = new Set<string>([parsed.primaryModelId]);
  for (const fallbackId of parsed.fallbackModelIds) {
    if (seen.has(fallbackId)) {
      throw new RoutingPolicyError(
        'duplicate_fallback',
        `Duplicate model in routing chain: ${fallbackId}`,
      );
    }
    seen.add(fallbackId);
  }

  const chain = [parsed.primaryModelId, ...parsed.fallbackModelIds];
  for (const modelId of chain) {
    const model = catalog.get(modelId);
    if (!model) {
      throw new RoutingPolicyError('unknown_model', `Unknown model in routing policy: ${modelId}`);
    }
    if (model.availability !== 'available') {
      throw new RoutingPolicyError(
        'model_unavailable',
        `Model is not available for routing: ${modelId}`,
      );
    }
    if (!modelSatisfiesRequirements(model.capabilities, requirements)) {
      throw new RoutingPolicyError(
        'incompatible_model',
        `Model ${modelId} is incompatible with operation ${parsed.operation}`,
      );
    }
  }

  if (!parsed.allowFallback && parsed.fallbackModelIds.length > 0) {
    throw new RoutingPolicyError(
      'invalid_policy',
      'Fallback models require allowFallback to be true.',
    );
  }

  return {
    operation: parsed.operation,
    primaryModelId: parsed.primaryModelId,
    fallbackModelIds: parsed.fallbackModelIds,
    allowFallback: parsed.allowFallback,
    source: 'override',
    revision: parsed.revision ?? 1,
  };
}
