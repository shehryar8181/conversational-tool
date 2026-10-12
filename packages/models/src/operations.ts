import { z } from 'zod';

/**
 * Controlled AI operations that may receive a routing policy (M41).
 * Aligned with M37 feature attribution — not free-form client strings.
 */
export const MODEL_ROUTING_OPERATIONS = [
  'question_detection',
  'answer_generation',
  'vision_understanding',
  'screen_coding',
  'screen_debugging',
  'translation',
  'suggested_reply',
  'resume_extraction',
  'realtime_transcription',
] as const;

export type ModelRoutingOperation = (typeof MODEL_ROUTING_OPERATIONS)[number];

export const modelRoutingOperationSchema = z.enum(MODEL_ROUTING_OPERATIONS);

export function isModelRoutingOperation(value: string): value is ModelRoutingOperation {
  return (MODEL_ROUTING_OPERATIONS as readonly string[]).includes(value);
}
