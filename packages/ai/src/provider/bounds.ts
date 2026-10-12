/** Server-enforced bounds for provider-neutral text requests. */
export const TEXT_GENERATION_BOUNDS = {
  maxInstructionsChars: 8_000,
  maxInputChars: 24_000,
  maxOutputTokens: 4_096,
  minOutputTokens: 1,
  maxSchemaNameChars: 64,
  maxTimeoutMs: 120_000,
  minTimeoutMs: 500,
  maxOperationIdChars: 128,
  /** Max images attached to one multimodal request (M27). */
  maxInputImages: 1,
  /** Max decoded image bytes per image (matches desktop capture ceiling). */
  maxImageBytes: 8 * 1024 * 1024,
} as const;
