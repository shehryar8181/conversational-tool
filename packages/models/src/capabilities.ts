import { z } from 'zod';

import {
  MODEL_ROUTING_OPERATIONS,
  type ModelRoutingOperation,
} from './operations.js';

/**
 * Capability flags for catalog models.
 * Unknown capabilities stay false — never default to true.
 */
export const modelCapabilitySchema = z.object({
  textGeneration: z.boolean(),
  streaming: z.boolean(),
  structuredOutput: z.boolean(),
  imageInput: z.boolean(),
  realtimeTranscription: z.boolean(),
});

export type ModelCapabilities = z.infer<typeof modelCapabilitySchema>;

/** Request-time requirements derived from the calling feature + request shape. */
export interface ModelCapabilityRequirements {
  readonly textGeneration?: boolean;
  readonly streaming?: boolean;
  readonly structuredOutput?: boolean;
  readonly imageInput?: boolean;
  readonly realtimeTranscription?: boolean;
}

/** Baseline requirements per routing operation (from actual feature contracts). */
export const OPERATION_CAPABILITY_REQUIREMENTS: Readonly<
  Record<ModelRoutingOperation, ModelCapabilityRequirements>
> = {
  question_detection: {
    textGeneration: true,
    structuredOutput: true,
  },
  answer_generation: {
    textGeneration: true,
    structuredOutput: true,
  },
  vision_understanding: {
    textGeneration: true,
    imageInput: true,
  },
  screen_coding: {
    textGeneration: true,
    imageInput: true,
  },
  screen_debugging: {
    textGeneration: true,
    imageInput: true,
  },
  translation: {
    textGeneration: true,
  },
  suggested_reply: {
    textGeneration: true,
  },
  resume_extraction: {
    textGeneration: true,
    structuredOutput: true,
  },
  realtime_transcription: {
    realtimeTranscription: true,
  },
};

export function mergeCapabilityRequirements(
  operation: ModelRoutingOperation,
  extra?: ModelCapabilityRequirements,
): ModelCapabilityRequirements {
  const base = OPERATION_CAPABILITY_REQUIREMENTS[operation];
  return {
    textGeneration: Boolean(base.textGeneration || extra?.textGeneration),
    streaming: Boolean(base.streaming || extra?.streaming),
    structuredOutput: Boolean(base.structuredOutput || extra?.structuredOutput),
    imageInput: Boolean(base.imageInput || extra?.imageInput),
    realtimeTranscription: Boolean(base.realtimeTranscription || extra?.realtimeTranscription),
  };
}

export function modelSatisfiesRequirements(
  capabilities: ModelCapabilities,
  requirements: ModelCapabilityRequirements,
): boolean {
  if (requirements.textGeneration && !capabilities.textGeneration) {
    return false;
  }
  if (requirements.streaming && !capabilities.streaming) {
    return false;
  }
  if (requirements.structuredOutput && !capabilities.structuredOutput) {
    return false;
  }
  if (requirements.imageInput && !capabilities.imageInput) {
    return false;
  }
  if (requirements.realtimeTranscription && !capabilities.realtimeTranscription) {
    return false;
  }
  return true;
}

export function listOperationCapabilityRequirements(): ReadonlyArray<{
  operation: ModelRoutingOperation;
  requirements: ModelCapabilityRequirements;
}> {
  return MODEL_ROUTING_OPERATIONS.map((operation) => ({
    operation,
    requirements: OPERATION_CAPABILITY_REQUIREMENTS[operation],
  }));
}
