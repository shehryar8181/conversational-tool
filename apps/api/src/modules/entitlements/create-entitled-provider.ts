import {
  createMeteredTextModelProvider,
  type AiUsageFeature,
  type AiUsageOperation,
  type TextModelProvider,
} from '@project/ai';
import type { FeatureFlagKey } from '@project/feature-flags';

import type { FeatureFlagService } from '../feature-flags/feature-flag-service.js';
import type { UsageMeteringService } from '../usage/usage-metering-service.js';
import type { QuotaAdmissionService } from './quota-admission-service.js';

export interface CreateEntitledTextProviderOptions {
  readonly provider: TextModelProvider;
  readonly metering: UsageMeteringService;
  readonly admission: QuotaAdmissionService;
  readonly defaultFeature?: AiUsageFeature;
  readonly defaultOperation?: AiUsageOperation;
  /**
   * Optional operational feature flag evaluated before M38 admission.
   * A true flag never bypasses entitlement or quota checks.
   */
  readonly featureFlags?: FeatureFlagService;
  readonly featureFlagKey?: FeatureFlagKey;
}

/**
 * Canonical M39→M38→M37 path:
 * feature flag → admit/reserve → provider → meter → finalize reservation.
 */
export function createEntitledTextModelProvider(
  options: CreateEntitledTextProviderOptions,
): TextModelProvider {
  return createMeteredTextModelProvider({
    provider: options.provider,
    defaultAttribution: {
      feature: options.defaultFeature,
      operation: options.defaultOperation,
    },
    beforeAttempt: async (context) => {
      if (options.featureFlags && options.featureFlagKey) {
        options.featureFlags.requireEnabled(options.featureFlagKey, {
          userId: context.userId,
        });
      }
      await options.admission.admit({
        userId: context.userId,
        feature: context.feature,
        operation: context.operation,
        attemptId: context.attemptId,
        reservedOutputTokens: context.request.maxOutputTokens,
      });
    },
    recordUsage: (event) => options.metering.record(event),
    afterAttempt: async (event) => {
      await options.admission.finalizeFromUsageEvent(event);
    },
  });
}
