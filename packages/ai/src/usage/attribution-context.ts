import { AsyncLocalStorage } from 'node:async_hooks';

import type { AiUsageAttribution } from './types.js';

const storage = new AsyncLocalStorage<AiUsageAttribution>();

/**
 * Run work with trusted server-side usage attribution.
 * Metered providers read this context; never accept client-supplied user IDs here.
 */
export function runWithAiUsageAttribution<T>(
  attribution: AiUsageAttribution,
  fn: () => T,
): T {
  return storage.run(attribution, fn);
}

export async function runWithAiUsageAttributionAsync<T>(
  attribution: AiUsageAttribution,
  fn: () => Promise<T>,
): Promise<T> {
  return storage.run(attribution, fn);
}

export function getAiUsageAttribution(): AiUsageAttribution | undefined {
  return storage.getStore();
}
