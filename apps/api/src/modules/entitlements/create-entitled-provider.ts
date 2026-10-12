import {
  createMeteredTextModelProvider,
  type AiUsageFeature,
  type AiUsageOperation,
  type TextModelProvider,
} from '@project/ai';

import type { UsageMeteringService } from '../usage/usage-metering-service.js';
import type { QuotaAdmissionService } from './quota-admission-service.js';

export interface CreateEntitledTextProviderOptions {
  readonly provider: TextModelProvider;
  readonly metering: UsageMeteringService;
  readonly admission: QuotaAdmissionService;
  readonly defaultFeature?: AiUsageFeature;
  readonly defaultOperation?: AiUsageOperation;
}

/**
 * Canonical M38+M37 path: admit (same attemptId) → provider → meter → finalize reservation.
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
