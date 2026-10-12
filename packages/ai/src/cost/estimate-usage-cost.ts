/**
 * Optional monetary estimate from metered units (M54).
 *
 * Does not invent provider prices. When rates are missing or incomplete,
 * status is `unknown` — never treat unknown as zero cost.
 */

export interface UsageCostUnits {
  readonly inputTokens?: number | null;
  readonly outputTokens?: number | null;
  readonly cachedInputTokens?: number | null;
  readonly audioDurationMs?: number | null;
  readonly imageCount?: number | null;
}

/**
 * Rates are optional and must come from verified configuration when used.
 * Units are currency-minor or floating currency units as supplied by the caller;
 * this helper does not define a currency.
 */
export interface UsageCostRates {
  readonly inputToken?: number | null;
  readonly outputToken?: number | null;
  /** When set, cached input is billed at this rate instead of inputToken. */
  readonly cachedInputToken?: number | null;
  readonly audioPerSecond?: number | null;
  readonly image?: number | null;
}

export type UsageCostEstimateStatus = 'estimated' | 'unknown';

export interface UsageCostEstimate {
  readonly status: UsageCostEstimateStatus;
  /** Present only when status === 'estimated'. */
  readonly amount?: number;
  readonly reason?:
    | 'missing_rates'
    | 'missing_usage'
    | 'partial_usage_without_rates'
    | 'ok';
}

function hasFiniteNonNegative(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/**
 * Estimate monetary cost from measured units and optional rates.
 * Unknown pricing or incomplete billable units → status unknown (not zero).
 */
export function estimateUsageCost(
  units: UsageCostUnits,
  rates?: UsageCostRates | null,
): UsageCostEstimate {
  const hasAnyUsage =
    hasFiniteNonNegative(units.inputTokens) ||
    hasFiniteNonNegative(units.outputTokens) ||
    hasFiniteNonNegative(units.cachedInputTokens) ||
    hasFiniteNonNegative(units.audioDurationMs) ||
    hasFiniteNonNegative(units.imageCount);

  if (!hasAnyUsage) {
    return { status: 'unknown', reason: 'missing_usage' };
  }

  if (!rates) {
    return { status: 'unknown', reason: 'missing_rates' };
  }

  let amount = 0;
  let applied = false;

  const uncachedInput = hasFiniteNonNegative(units.inputTokens)
    ? Math.max(
        0,
        units.inputTokens -
          (hasFiniteNonNegative(units.cachedInputTokens) ? units.cachedInputTokens : 0),
      )
    : null;

  if (hasFiniteNonNegative(uncachedInput)) {
    if (!hasFiniteNonNegative(rates.inputToken)) {
      return { status: 'unknown', reason: 'partial_usage_without_rates' };
    }
    amount += uncachedInput * rates.inputToken;
    applied = true;
  }

  if (hasFiniteNonNegative(units.cachedInputTokens) && units.cachedInputTokens > 0) {
    const cachedRate = hasFiniteNonNegative(rates.cachedInputToken)
      ? rates.cachedInputToken
      : rates.inputToken;
    if (!hasFiniteNonNegative(cachedRate)) {
      return { status: 'unknown', reason: 'partial_usage_without_rates' };
    }
    amount += units.cachedInputTokens * cachedRate;
    applied = true;
  }

  if (hasFiniteNonNegative(units.outputTokens)) {
    if (!hasFiniteNonNegative(rates.outputToken)) {
      return { status: 'unknown', reason: 'partial_usage_without_rates' };
    }
    amount += units.outputTokens * rates.outputToken;
    applied = true;
  }

  if (hasFiniteNonNegative(units.audioDurationMs) && units.audioDurationMs > 0) {
    if (!hasFiniteNonNegative(rates.audioPerSecond)) {
      return { status: 'unknown', reason: 'partial_usage_without_rates' };
    }
    amount += (units.audioDurationMs / 1000) * rates.audioPerSecond;
    applied = true;
  }

  if (hasFiniteNonNegative(units.imageCount) && units.imageCount > 0) {
    if (!hasFiniteNonNegative(rates.image)) {
      return { status: 'unknown', reason: 'partial_usage_without_rates' };
    }
    amount += units.imageCount * rates.image;
    applied = true;
  }

  if (!applied) {
    return { status: 'unknown', reason: 'missing_rates' };
  }

  return { status: 'estimated', amount, reason: 'ok' };
}
