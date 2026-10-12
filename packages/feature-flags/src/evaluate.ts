import type { FeatureFlagOverrides } from './overrides.js';
import {
  FEATURE_FLAG_REGISTRY,
  isFeatureFlagKey,
  type FeatureFlagKey,
} from './registry.js';
import { isInPercentageRollout } from './rollout.js';

export type FeatureFlagDecisionSource =
  | 'default'
  | 'global_override'
  | 'percentage_rollout'
  | 'account_targeting'
  | 'default_missing_identity'
  | 'unknown_flag';

export interface FeatureFlagEvaluationContext {
  /** Trusted authenticated account id. Never accept client-supplied impersonation here. */
  readonly userId?: string;
}

export interface FeatureFlagDecision {
  readonly flagKey: string;
  readonly enabled: boolean;
  readonly source: FeatureFlagDecisionSource;
}

export interface FeatureFlagEvaluatorOptions {
  readonly overrides?: FeatureFlagOverrides;
}

/**
 * Pure, deterministic feature-flag evaluation.
 * Does not grant entitlements, bypass quotas, or replace auth/authorization.
 */
export class FeatureFlagEvaluator {
  private readonly overrides: FeatureFlagOverrides;

  constructor(options: FeatureFlagEvaluatorOptions = {}) {
    this.overrides = options.overrides ?? {};
  }

  evaluate(flagKey: string, context: FeatureFlagEvaluationContext = {}): FeatureFlagDecision {
    if (!isFeatureFlagKey(flagKey)) {
      return { flagKey, enabled: false, source: 'unknown_flag' };
    }
    return this.evaluateKnown(flagKey, context);
  }

  evaluateKnown(
    flagKey: FeatureFlagKey,
    context: FeatureFlagEvaluationContext = {},
  ): FeatureFlagDecision {
    const definition = FEATURE_FLAG_REGISTRY[flagKey];
    const override = this.overrides[flagKey];

    if (!override) {
      return {
        flagKey,
        enabled: definition.defaultEnabled,
        source: 'default',
      };
    }

    // Emergency / global disable always wins.
    if (override.enabled === false) {
      return { flagKey, enabled: false, source: 'global_override' };
    }

    if (override.enabledAccountIds && override.enabledAccountIds.length > 0) {
      if (context.userId && override.enabledAccountIds.includes(context.userId)) {
        return { flagKey, enabled: true, source: 'account_targeting' };
      }
    }

    if (override.percentage !== undefined) {
      if (!context.userId) {
        // Do not invent identity; do not grant a targeted rollout without trust.
        return {
          flagKey,
          enabled: definition.defaultEnabled,
          source: 'default_missing_identity',
        };
      }
      return {
        flagKey,
        enabled: isInPercentageRollout(flagKey, context.userId, override.percentage),
        source: 'percentage_rollout',
      };
    }

    if (override.enabled === true) {
      return { flagKey, enabled: true, source: 'global_override' };
    }

    // Targeting list present but this account is not on it, and no percentage:
    // fall through to registry default (not an implicit deny for established features).
    return {
      flagKey,
      enabled: definition.defaultEnabled,
      source: 'default',
    };
  }

  isEnabled(flagKey: string, context: FeatureFlagEvaluationContext = {}): boolean {
    return this.evaluate(flagKey, context).enabled;
  }
}
