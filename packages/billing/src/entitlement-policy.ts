/**
 * M38 — server-side entitlement policy catalog.
 * No Stripe, prices, or subscription lifecycle. Numeric limits are optional and
 * must be explicitly configured; the default policy preserves current behavior.
 */

import { z } from 'zod';

/** Capabilities aligned with M37 AI usage features. */
export const ENTITLEMENT_CAPABILITIES = [
  'question_detection',
  'answer_generation',
  'vision_understanding',
  'screen_coding',
  'screen_debugging',
  'translation',
  'suggested_reply',
  'resume_extraction',
  'realtime_transcription',
] as const;

export type EntitlementCapability = (typeof ENTITLEMENT_CAPABILITIES)[number];

/** Strict quotas currently enforceable with a defensible reservation strategy. */
export const ENTITLEMENT_QUOTA_METRICS = [
  'request_attempts',
  'output_tokens',
] as const;

export type EntitlementQuotaMetric = (typeof ENTITLEMENT_QUOTA_METRICS)[number];

export const ENTITLEMENT_QUOTA_WINDOWS = ['day', 'month'] as const;
export type EntitlementQuotaWindow = (typeof ENTITLEMENT_QUOTA_WINDOWS)[number];

export const entitlementQuotaLimitSchema = z
  .object({
    metric: z.enum(ENTITLEMENT_QUOTA_METRICS),
    window: z.enum(ENTITLEMENT_QUOTA_WINDOWS),
    limit: z.number().int().positive().max(100_000_000),
    scope: z.enum(['account', 'capability']),
    capability: z.enum(ENTITLEMENT_CAPABILITIES).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.scope === 'capability' && !value.capability) {
      ctx.addIssue({
        code: 'custom',
        message: 'capability is required when scope is capability.',
        path: ['capability'],
      });
    }
    if (value.scope === 'account' && value.capability) {
      ctx.addIssue({
        code: 'custom',
        message: 'capability must be omitted when scope is account.',
        path: ['capability'],
      });
    }
  });

export type EntitlementQuotaLimit = z.infer<typeof entitlementQuotaLimitSchema>;

export const entitlementPolicySchema = z
  .object({
    key: z
      .string()
      .min(1)
      .max(64)
      .regex(/^[a-z][a-z0-9_]*$/, 'policy key must be snake_case'),
    name: z.string().min(1).max(128),
    description: z.string().max(512).optional(),
    /** When true, all known capabilities are allowed unless denied. */
    allowAllCapabilities: z.boolean().default(true),
    allowedCapabilities: z.array(z.enum(ENTITLEMENT_CAPABILITIES)).max(32).default([]),
    deniedCapabilities: z.array(z.enum(ENTITLEMENT_CAPABILITIES)).max(32).default([]),
    quotas: z.array(entitlementQuotaLimitSchema).max(32).default([]),
  })
  .strict()
  .superRefine((policy, ctx) => {
    if (!policy.allowAllCapabilities && policy.allowedCapabilities.length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'allowedCapabilities must be non-empty when allowAllCapabilities is false.',
        path: ['allowedCapabilities'],
      });
    }
  });

export type EntitlementPolicy = z.infer<typeof entitlementPolicySchema>;

/** Backward-compatible default: all current AI capabilities, no numeric limits. */
export const DEFAULT_ENTITLEMENT_POLICY: EntitlementPolicy = entitlementPolicySchema.parse({
  key: 'default',
  name: 'Default (unrestricted)',
  description:
    'Preserves current product behavior. No request or token quotas until explicitly configured.',
  allowAllCapabilities: true,
  allowedCapabilities: [],
  deniedCapabilities: [],
  quotas: [],
});

/**
 * Paid Pro plan (M60). Capability set currently matches `default` until an approved
 * commercial free/paid capability split exists — assignment still tracks subscription state.
 */
export const PRO_ENTITLEMENT_POLICY: EntitlementPolicy = entitlementPolicySchema.parse({
  key: 'pro',
  name: 'Pro',
  description:
    'Subscription-derived Pro plan. Capabilities match the current unrestricted product default until paid-only features are commercially defined.',
  allowAllCapabilities: true,
  allowedCapabilities: [],
  deniedCapabilities: [],
  quotas: [],
});

/** Restrictive fixture for automated enforcement tests — not a product plan. */
export const TEST_RESTRICTED_ENTITLEMENT_POLICY: EntitlementPolicy = entitlementPolicySchema.parse({
  key: 'test_restricted',
  name: 'Test restricted',
  description: 'Fixture policy used only in automated tests.',
  allowAllCapabilities: false,
  allowedCapabilities: ['answer_generation', 'question_detection'],
  deniedCapabilities: ['resume_extraction', 'realtime_transcription'],
  quotas: [
    {
      metric: 'request_attempts',
      window: 'day',
      limit: 2,
      scope: 'account',
    },
  ],
});

const BUILTIN_POLICIES: ReadonlyMap<string, EntitlementPolicy> = new Map([
  [DEFAULT_ENTITLEMENT_POLICY.key, DEFAULT_ENTITLEMENT_POLICY],
  [PRO_ENTITLEMENT_POLICY.key, PRO_ENTITLEMENT_POLICY],
  [TEST_RESTRICTED_ENTITLEMENT_POLICY.key, TEST_RESTRICTED_ENTITLEMENT_POLICY],
]);

export function isEntitlementCapability(value: string): value is EntitlementCapability {
  return (ENTITLEMENT_CAPABILITIES as readonly string[]).includes(value);
}

export function getBuiltinEntitlementPolicy(key: string): EntitlementPolicy | null {
  return BUILTIN_POLICIES.get(key) ?? null;
}

export function listBuiltinEntitlementPolicies(): readonly EntitlementPolicy[] {
  return [...BUILTIN_POLICIES.values()];
}

export function capabilityIsAllowed(
  policy: EntitlementPolicy,
  capability: EntitlementCapability,
): boolean {
  if (policy.deniedCapabilities.includes(capability)) {
    return false;
  }
  if (policy.allowAllCapabilities) {
    return true;
  }
  return policy.allowedCapabilities.includes(capability);
}

export function utcWindowBounds(
  window: EntitlementQuotaWindow,
  now: Date = new Date(),
): { readonly start: Date; readonly end: Date } {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();
  if (window === 'day') {
    const start = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
    const end = new Date(Date.UTC(year, month, day + 1, 0, 0, 0, 0));
    return { start, end };
  }
  const start = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0, 0));
  return { start, end };
}
