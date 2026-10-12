import { z } from 'zod';

/**
 * Stable feature-flag keys for implemented product capabilities.
 * Unknown keys never silently enable.
 */
export const FEATURE_FLAG_KEYS = [
  'screen_vision',
  'language_barrier',
  'resume_ai_analysis',
] as const;

export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[number];

export const featureFlagKeySchema = z.enum(FEATURE_FLAG_KEYS);

export function isFeatureFlagKey(value: string): value is FeatureFlagKey {
  return (FEATURE_FLAG_KEYS as readonly string[]).includes(value);
}

export interface FeatureFlagDefinition {
  readonly key: FeatureFlagKey;
  readonly description: string;
  /** Established product behavior when no override is configured. */
  readonly defaultEnabled: boolean;
  /** When true, percentage rollout overrides are accepted. */
  readonly allowsPercentage: boolean;
  /** When true, trusted enabledAccountIds overrides are accepted. */
  readonly allowsAccountTargeting: boolean;
  /** Safe to expose effective boolean to authenticated clients for UI. */
  readonly clientVisible: boolean;
}

/**
 * Built-in registry. Defaults preserve current production behavior (enabled).
 */
export const FEATURE_FLAG_REGISTRY: Readonly<Record<FeatureFlagKey, FeatureFlagDefinition>> = {
  screen_vision: {
    key: 'screen_vision',
    description: 'Screen capture vision / coding / debugging analysis (M27–M29).',
    defaultEnabled: true,
    allowsPercentage: true,
    allowsAccountTargeting: true,
    clientVisible: true,
  },
  language_barrier: {
    key: 'language_barrier',
    description: 'Language barrier translation and suggested replies (M33).',
    defaultEnabled: true,
    allowsPercentage: true,
    allowsAccountTargeting: true,
    clientVisible: true,
  },
  resume_ai_analysis: {
    key: 'resume_ai_analysis',
    description: 'AI-assisted resume structured extraction after explicit consent (M36).',
    defaultEnabled: true,
    allowsPercentage: true,
    allowsAccountTargeting: true,
    clientVisible: true,
  },
};

export function getFeatureFlagDefinition(key: FeatureFlagKey): FeatureFlagDefinition {
  return FEATURE_FLAG_REGISTRY[key];
}

export function listFeatureFlagDefinitions(): readonly FeatureFlagDefinition[] {
  return FEATURE_FLAG_KEYS.map((key) => FEATURE_FLAG_REGISTRY[key]);
}
