import {
  createRoutedTextModelProvider,
  createTextModelProvider,
  type AiUsageFeature,
  type AiUsageOperation,
  type TextModelProvider,
  type TextProviderId,
} from '@project/ai';
import type { FeatureFlagKey } from '@project/feature-flags';
import type { ModelRouter, ModelRoutingOperation } from '@project/models';

import { createEntitledTextModelProvider } from '../entitlements/create-entitled-provider.js';
import type { QuotaAdmissionService } from '../entitlements/quota-admission-service.js';
import type { FeatureFlagService } from '../feature-flags/feature-flag-service.js';
import type { UsageMeteringService } from '../usage/usage-metering-service.js';

export interface CreateRoutedEntitledTextProviderOptions {
  readonly router: ModelRouter;
  readonly routingOperation: ModelRoutingOperation;
  readonly provider: TextProviderId;
  readonly apiKey: string;
  /** Factory fallback when routing resolve fails; prefer router resolution. */
  readonly fallbackModel: string;
  readonly requestTimeoutMs: number;
  readonly metering: UsageMeteringService;
  readonly admission: QuotaAdmissionService;
  readonly defaultFeature: AiUsageFeature;
  readonly defaultOperation?: AiUsageOperation;
  readonly featureFlags?: FeatureFlagService;
  readonly featureFlagKey?: FeatureFlagKey;
}

/**
 * Canonical M41→M39→M38→M16→M37 stack:
 * route (outer) → flag/admit/meter → provider.
 * Each fallback attempt re-enters admission and metering.
 */
export function createRoutedEntitledTextProvider(
  options: CreateRoutedEntitledTextProviderOptions,
): TextModelProvider {
  let factoryModel = options.fallbackModel;
  try {
    const decision = options.router.resolve({ operation: options.routingOperation });
    factoryModel = decision.selected.providerFacingId;
  } catch {
    // Keep env fallback model; runtime resolve will still fail safely if incompatible.
  }

  const inner = createTextModelProvider({
    provider: options.provider,
    apiKey: options.apiKey,
    model: factoryModel,
    requestTimeoutMs: options.requestTimeoutMs,
  });

  const entitled = createEntitledTextModelProvider({
    provider: inner,
    metering: options.metering,
    admission: options.admission,
    defaultFeature: options.defaultFeature,
    defaultOperation: options.defaultOperation,
    featureFlags: options.featureFlags,
    featureFlagKey: options.featureFlagKey,
  });

  return createRoutedTextModelProvider({
    provider: entitled,
    router: options.router,
    defaultOperation: options.routingOperation,
  });
}
