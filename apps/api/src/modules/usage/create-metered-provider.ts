import {
  createMeteredTextModelProvider,
  createTextModelProvider,
  type AiUsageFeature,
  type AiUsageOperation,
  type TextModelProvider,
  type TextProviderId,
} from '@project/ai';

import type { UsageMeteringService } from './usage-metering-service.js';

export function createMeteredTextProvider(options: {
  readonly metering: UsageMeteringService;
  readonly provider: TextProviderId;
  readonly apiKey: string;
  readonly model: string;
  readonly requestTimeoutMs: number;
  readonly defaultFeature: AiUsageFeature;
  readonly defaultOperation?: AiUsageOperation;
}): TextModelProvider {
  const inner = createTextModelProvider({
    provider: options.provider,
    apiKey: options.apiKey,
    model: options.model,
    requestTimeoutMs: options.requestTimeoutMs,
  });
  return createMeteredTextModelProvider({
    provider: inner,
    recordUsage: options.metering.createRecorder(),
    defaultAttribution: {
      feature: options.defaultFeature,
      operation: options.defaultOperation,
    },
  });
}
