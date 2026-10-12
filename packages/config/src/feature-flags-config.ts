import {
  emptyFeatureFlagOverrides,
  parseFeatureFlagOverrides,
  type FeatureFlagOverrides,
} from '@project/feature-flags';

import { getOptionalEnv } from './runtime-config.js';

export interface FeatureFlagsConfig {
  /**
   * Validated operator overrides loaded from FEATURE_FLAGS_OVERRIDES.
   * Missing/empty env → empty overrides (registry defaults apply).
   * Updates require process restart (canonical env config model).
   */
  readonly overrides: FeatureFlagOverrides;
}

/**
 * Load feature-flag overrides from the trusted server environment.
 * Source of truth: FEATURE_FLAGS_OVERRIDES JSON object (not a public API).
 */
export function loadFeatureFlagsConfig(): FeatureFlagsConfig {
  const raw = getOptionalEnv('FEATURE_FLAGS_OVERRIDES');
  if (!raw) {
    return { overrides: emptyFeatureFlagOverrides() };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new Error(
      'FEATURE_FLAGS_OVERRIDES must be valid JSON object of flag overrides (e.g. {"screen_vision":{"enabled":false}}).',
    );
  }

  try {
    return { overrides: parseFeatureFlagOverrides(parsed) };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'invalid overrides';
    throw new Error(`FEATURE_FLAGS_OVERRIDES is invalid: ${message}`);
  }
}
