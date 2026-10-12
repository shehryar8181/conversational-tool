import { z } from 'zod';

import {
  FEATURE_FLAG_KEYS,
  FEATURE_FLAG_REGISTRY,
  type FeatureFlagKey,
} from './registry.js';

/**
 * Per-flag operator override. Omitting a key restores the registry default.
 */
export const featureFlagOverrideSchema = z
  .object({
    /** Global enable/disable. `false` is an emergency kill switch and wins over targeting/percentage. */
    enabled: z.boolean().optional(),
    /** Deterministic account rollout 0–100. Requires allowsPercentage on the flag definition. */
    percentage: z.number().int().min(0).max(100).optional(),
    /** Trusted account IDs explicitly enabled. Never accept client-supplied IDs into this list. */
    enabledAccountIds: z.array(z.string().min(1).max(128)).max(10_000).optional(),
  })
  .strict();

export type FeatureFlagOverride = z.infer<typeof featureFlagOverrideSchema>;

/** Partial map: omitted keys use registry defaults. */
export const featureFlagOverridesSchema = z
  .object({
    screen_vision: featureFlagOverrideSchema.optional(),
    language_barrier: featureFlagOverrideSchema.optional(),
    resume_ai_analysis: featureFlagOverrideSchema.optional(),
  })
  .strict()
  .superRefine((overrides, ctx) => {
    for (const key of FEATURE_FLAG_KEYS) {
      const def = FEATURE_FLAG_REGISTRY[key];
      const value = overrides[key];
      if (!value) {
        continue;
      }
      if (value.percentage !== undefined && !def.allowsPercentage) {
        ctx.addIssue({
          code: 'custom',
          message: `Flag "${key}" does not allow percentage rollout.`,
          path: [key, 'percentage'],
        });
      }
      if (value.enabledAccountIds !== undefined && !def.allowsAccountTargeting) {
        ctx.addIssue({
          code: 'custom',
          message: `Flag "${key}" does not allow account targeting.`,
          path: [key, 'enabledAccountIds'],
        });
      }
      if (
        value.enabledAccountIds !== undefined &&
        new Set(value.enabledAccountIds).size !== value.enabledAccountIds.length
      ) {
        ctx.addIssue({
          code: 'custom',
          message: `Flag "${key}" enabledAccountIds must be unique.`,
          path: [key, 'enabledAccountIds'],
        });
      }
    }
  });

export type FeatureFlagOverrides = {
  readonly [K in FeatureFlagKey]?: FeatureFlagOverride;
};

export function parseFeatureFlagOverrides(input: unknown): FeatureFlagOverrides {
  if (input === undefined || input === null) {
    return {};
  }
  if (typeof input === 'object' && !Array.isArray(input)) {
    for (const key of Object.keys(input as Record<string, unknown>)) {
      if (!FEATURE_FLAG_KEYS.includes(key as FeatureFlagKey)) {
        throw new Error(
          `Unknown feature flag override key "${key}". Known keys: ${FEATURE_FLAG_KEYS.join(', ')}.`,
        );
      }
    }
  }
  return featureFlagOverridesSchema.parse(input);
}

export function emptyFeatureFlagOverrides(): FeatureFlagOverrides {
  return {};
}
