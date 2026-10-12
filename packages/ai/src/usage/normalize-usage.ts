import type { TextTokenUsage } from '../provider/types.js';
import type { AiUsageMeasurementSource, ValidatedTokenUsage } from './types.js';

/** Soft ceiling to reject implausible corrupted metadata (not a product quota). */
export const MAX_PLAUSIBLE_TOKEN_COUNT = 10_000_000;

function isValidTokenCount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_PLAUSIBLE_TOKEN_COUNT
  );
}

/**
 * Normalize provider usage into validated nonnegative integers.
 * Malformed fields are dropped (not coerced to zero).
 * Missing usage → measurementSource: unavailable (not zero).
 */
export function normalizeProviderTokenUsage(
  usage: TextTokenUsage | null | undefined,
): ValidatedTokenUsage {
  if (!usage) {
    return { measurementSource: 'unavailable' };
  }

  const inputTokens = isValidTokenCount(usage.inputTokens) ? usage.inputTokens : undefined;
  const outputTokens = isValidTokenCount(usage.outputTokens) ? usage.outputTokens : undefined;
  const cachedInputTokens = isValidTokenCount(usage.cachedInputTokens)
    ? usage.cachedInputTokens
    : undefined;
  const reasoningTokens = isValidTokenCount(usage.reasoningTokens)
    ? usage.reasoningTokens
    : undefined;

  let totalTokens = isValidTokenCount(usage.totalTokens) ? usage.totalTokens : undefined;

  // Only derive total when provider omitted it and we have non-overlapping parts.
  // Do not add cached into input+output (cached is typically a subset of input).
  if (totalTokens === undefined && inputTokens !== undefined && outputTokens !== undefined) {
    const derived = inputTokens + outputTokens;
    if (isValidTokenCount(derived)) {
      totalTokens = derived;
    }
  }

  const hasAny =
    inputTokens !== undefined ||
    outputTokens !== undefined ||
    totalTokens !== undefined ||
    cachedInputTokens !== undefined ||
    reasoningTokens !== undefined;

  if (!hasAny) {
    return { measurementSource: 'unavailable' };
  }

  const measurementSource: AiUsageMeasurementSource = 'provider_reported';

  return {
    inputTokens,
    outputTokens,
    totalTokens,
    cachedInputTokens,
    reasoningTokens,
    measurementSource,
  };
}
