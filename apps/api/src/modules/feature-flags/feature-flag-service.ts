import {
  FeatureFlagEvaluator,
  FEATURE_FLAG_REGISTRY,
  isFeatureFlagKey,
  listFeatureFlagDefinitions,
  type FeatureFlagDecision,
  type FeatureFlagEvaluationContext,
  type FeatureFlagKey,
  type FeatureFlagOverrides,
} from '@project/feature-flags';

import { ApiError } from '../../errors/api-error.js';

export interface FeatureFlagServiceOptions {
  readonly overrides: FeatureFlagOverrides;
}

/**
 * Server-side feature-flag gate. Flags never grant entitlements or bypass quotas.
 */
export class FeatureFlagService {
  private readonly evaluator: FeatureFlagEvaluator;

  constructor(options: FeatureFlagServiceOptions) {
    this.evaluator = new FeatureFlagEvaluator({ overrides: options.overrides });
  }

  evaluate(flagKey: string, context: FeatureFlagEvaluationContext = {}): FeatureFlagDecision {
    return this.evaluator.evaluate(flagKey, context);
  }

  isEnabled(flagKey: FeatureFlagKey, context: FeatureFlagEvaluationContext = {}): boolean {
    return this.evaluator.evaluateKnown(flagKey, context).enabled;
  }

  /**
   * Throw FEATURE_DISABLED when the flag is off for this trusted context.
   * Call before provider submission / side effects.
   */
  requireEnabled(flagKey: FeatureFlagKey, context: FeatureFlagEvaluationContext): void {
    const decision = this.evaluator.evaluateKnown(flagKey, context);
    if (!decision.enabled) {
      throw new ApiError('FEATURE_DISABLED', 'This feature is not currently available.', {
        details: [{ path: 'feature', message: flagKey }],
      });
    }
  }

  /** Client-safe effective flags for authenticated UI presentation only. */
  listClientVisible(context: FeatureFlagEvaluationContext): ReadonlyArray<{
    key: FeatureFlagKey;
    enabled: boolean;
  }> {
    return listFeatureFlagDefinitions()
      .filter((definition) => definition.clientVisible)
      .map((definition) => ({
        key: definition.key,
        enabled: this.evaluator.evaluateKnown(definition.key, context).enabled,
      }));
  }
}

export function resolveFeatureFlagKey(value: string): FeatureFlagKey | null {
  return isFeatureFlagKey(value) ? value : null;
}

export function featureFlagDefaultEnabled(flagKey: FeatureFlagKey): boolean {
  return FEATURE_FLAG_REGISTRY[flagKey].defaultEnabled;
}
