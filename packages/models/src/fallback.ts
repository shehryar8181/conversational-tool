/**
 * Failure categories that may advance to a configured compatible fallback model.
 * Structured categories only — do not parse free-form error messages here.
 *
 * M54: `timeout` is intentionally excluded. A client/application timeout does not
 * prove the provider failed to process the request; falling back risks a second
 * billable attempt for an uncertain outcome.
 */

export const FALLBACK_ELIGIBLE_FAILURE_CATEGORIES = [
  'rate_limited',
  'network_error',
  'provider_unavailable',
  'unsupported_model',
] as const;

export type FallbackEligibleFailureCategory =
  (typeof FALLBACK_ELIGIBLE_FAILURE_CATEGORIES)[number];

/** Categories that must never trigger a model fallback. */
export const FALLBACK_FORBIDDEN_FAILURE_CATEGORIES = [
  'missing_configuration',
  'authentication_failed',
  'invalid_request',
  'invalid_response',
  'quota_exceeded',
  'cancelled',
  'timeout',
  'unknown_provider_error',
] as const;

export type FallbackDecisionReason =
  | 'eligible'
  | 'not_retryable_category'
  | 'fallback_disabled'
  | 'no_remaining_candidates'
  | 'partial_output_emitted'
  | 'cancelled'
  | 'entitlement_or_quota'
  | 'feature_disabled'
  | 'application_validation'
  | 'metering_failure'
  | 'realtime_session_active';

export function isFallbackEligibleCategory(category: string): boolean {
  return (FALLBACK_ELIGIBLE_FAILURE_CATEGORIES as readonly string[]).includes(category);
}

export function shouldAttemptFallback(options: {
  readonly category: string;
  readonly allowFallback: boolean;
  readonly remainingCandidates: number;
  readonly partialOutputEmitted: boolean;
  readonly cancelled: boolean;
}): { readonly allowed: boolean; readonly reason: FallbackDecisionReason } {
  if (options.cancelled) {
    return { allowed: false, reason: 'cancelled' };
  }
  if (options.partialOutputEmitted) {
    return { allowed: false, reason: 'partial_output_emitted' };
  }
  if (!options.allowFallback) {
    return { allowed: false, reason: 'fallback_disabled' };
  }
  if (options.remainingCandidates <= 0) {
    return { allowed: false, reason: 'no_remaining_candidates' };
  }
  if (!isFallbackEligibleCategory(options.category)) {
    return { allowed: false, reason: 'not_retryable_category' };
  }
  return { allowed: true, reason: 'eligible' };
}
