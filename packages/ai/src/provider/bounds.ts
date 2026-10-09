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
} as const;
