import { randomUUID } from 'node:crypto';

import type { AiUsageEventDraft, AiUsageFeature, AiUsageOperation } from '@project/ai';
import {
  DEFAULT_ENTITLEMENT_POLICY,
  capabilityIsAllowed,
  getBuiltinEntitlementPolicy,
  isEntitlementCapability,
  utcWindowBounds,
  type EntitlementCapability,
  type EntitlementPolicy,
  type EntitlementQuotaLimit,
} from '@project/billing';
import {
  AiQuotaReservationsRepository,
  EntitlementAssignmentsRepository,
  acquireUserQuotaLock,
  withTransaction,
  type AppDatabase,
} from '@project/db';
import type { Logger } from '@project/telemetry';

import { ApiError } from '../../errors/api-error.js';
import { extractApiError, mapDatabaseErrorToApi } from '../../lib/map-database-error.js';

export interface QuotaAdmissionRequest {
  readonly userId: string;
  readonly feature: AiUsageFeature;
  readonly operation: AiUsageOperation;
  /** Stable attempt id; generated when omitted. */
  readonly attemptId?: string;
  /** Required when the effective policy includes an output_tokens quota. */
  readonly reservedOutputTokens?: number;
  readonly now?: Date;
}

export interface QuotaAdmissionGrant {
  readonly attemptId: string;
  readonly policyKey: string;
  readonly reserved: boolean;
  readonly windowEnd: Date | null;
}

export interface QuotaAdmissionServiceDeps {
  readonly db: AppDatabase;
  readonly logger: Logger;
  /** Extra policies for tests/ops (builtin catalog still wins on key collision). */
  readonly extraPolicies?: ReadonlyMap<string, EntitlementPolicy>;
  readonly defaultPolicyKey?: string;
}

const RESERVATION_TTL_MS = 30 * 60 * 1000;

/**
 * Canonical M38 admission gate: resolve policy, check capability, atomically reserve quota.
 * Call before any external AI provider submission.
 */
export class QuotaAdmissionService {
  private readonly db: AppDatabase;
  private readonly logger: Logger;
  private readonly extraPolicies: ReadonlyMap<string, EntitlementPolicy>;
  private readonly defaultPolicyKey: string;

  constructor(deps: QuotaAdmissionServiceDeps) {
    this.db = deps.db;
    this.logger = deps.logger;
    this.extraPolicies = deps.extraPolicies ?? new Map();
    this.defaultPolicyKey = deps.defaultPolicyKey ?? DEFAULT_ENTITLEMENT_POLICY.key;
  }

  resolvePolicy(policyKey: string): EntitlementPolicy {
    const builtin = getBuiltinEntitlementPolicy(policyKey);
    if (builtin) {
      return builtin;
    }
    const extra = this.extraPolicies.get(policyKey);
    if (extra) {
      return extra;
    }
    throw new ApiError('ENTITLEMENT_DENIED', 'Entitlement policy is missing or invalid.', {
      details: [{ path: 'policyKey', message: 'unknown_policy' }],
    });
  }

  async resolveEffectivePolicy(
    userId: string,
    at: Date = new Date(),
  ): Promise<EntitlementPolicy> {
    try {
      const assignments = new EntitlementAssignmentsRepository(this.db);
      const assignment = await assignments.findEffectiveForUser(userId, at);
      const key = assignment?.policyKey ?? this.defaultPolicyKey;
      return this.resolvePolicy(key);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async admit(request: QuotaAdmissionRequest): Promise<QuotaAdmissionGrant> {
    if (!isEntitlementCapability(request.feature)) {
      throw new ApiError('ENTITLEMENT_DENIED', 'This capability is not entitled.', {
        details: [{ path: 'feature', message: request.feature }],
      });
    }
    const capability = request.feature as EntitlementCapability;
    const attemptId = request.attemptId ?? randomUUID();
    const now = request.now ?? new Date();

    try {
      return await withTransaction(this.db, async (tx) => {
        await acquireUserQuotaLock(tx, request.userId);

        const assignments = new EntitlementAssignmentsRepository(tx);
        const reservations = new AiQuotaReservationsRepository(tx);

        const existing = await reservations.findByAttemptId(attemptId);
        if (existing) {
          return {
            attemptId,
            policyKey: existing.policyKey,
            reserved: existing.status !== 'released',
            windowEnd: existing.windowEnd,
          };
        }

        const assignment = await assignments.findEffectiveForUser(request.userId, now);
        const policyKey = assignment?.policyKey ?? this.defaultPolicyKey;
        const policy = this.resolvePolicy(policyKey);

        if (!capabilityIsAllowed(policy, capability)) {
          throw new ApiError(
            'ENTITLEMENT_DENIED',
            'Your account is not entitled to use this capability.',
            {
              details: [{ path: 'capability', message: capability }],
            },
          );
        }

        if (policy.quotas.length === 0) {
          return {
            attemptId,
            policyKey: policy.key,
            reserved: false,
            windowEnd: null,
          };
        }

        const primaryWindow = pickPrimaryWindow(policy.quotas);
        const bounds = utcWindowBounds(primaryWindow, now);

        for (const limit of policy.quotas) {
          await assertQuotaHeadroom({
            reservations,
            limit,
            userId: request.userId,
            capability,
            reservedOutputTokens: request.reservedOutputTokens,
            now,
          });
        }

        const needsOutputReserve = policy.quotas.some((q) => q.metric === 'output_tokens');
        if (needsOutputReserve) {
          const reserved = request.reservedOutputTokens;
          if (
            reserved === undefined ||
            !Number.isInteger(reserved) ||
            reserved < 0 ||
            !Number.isFinite(reserved)
          ) {
            throw new ApiError(
              'DEPENDENCY_UNAVAILABLE',
              'This policy requires an output-token reservation that cannot be established safely.',
              {
                details: [{ path: 'reservedOutputTokens', message: 'required' }],
              },
            );
          }
        }

        await reservations.insertIdempotent({
          attemptId,
          userId: request.userId,
          policyKey: policy.key,
          feature: request.feature,
          operation: request.operation,
          windowStart: bounds.start,
          windowEnd: bounds.end,
          reservedRequests: 1,
          reservedOutputTokens: request.reservedOutputTokens ?? null,
          expiresAt: new Date(now.getTime() + RESERVATION_TTL_MS),
          status: 'in_flight',
        });

        return {
          attemptId,
          policyKey: policy.key,
          reserved: true,
          windowEnd: bounds.end,
        };
      });
    } catch (error) {
      const apiError = extractApiError(error);
      if (apiError) {
        throw apiError;
      }
      this.logger.error('quota-admission-unavailable', {
        feature: request.feature,
        reason: error instanceof Error ? error.name : 'unknown',
      });
      // Strict policies must not silently become unlimited when quota state is unavailable.
      throw new ApiError(
        'DEPENDENCY_UNAVAILABLE',
        'Usage entitlement state is temporarily unavailable.',
      );
    }
  }

  /**
   * Reconcile reservation with M37 usage. Never invents zero tokens for unavailable measurement.
   * Failures are logged; does not rethrow to preserve soft-fail AI response contract.
   */
  async finalizeFromUsageEvent(event: AiUsageEventDraft): Promise<void> {
    try {
      const reservations = new AiQuotaReservationsRepository(this.db);
      const existing = await reservations.findByAttemptId(event.attemptId);
      if (!existing) {
        return;
      }
      if (existing.status === 'finalized' || existing.status === 'released') {
        return;
      }

      const usageUnavailable = event.usage.measurementSource === 'unavailable';
      // When measurement is unavailable, finalized token fields stay null and
      // window sums fall back to reservedOutputTokens (never invent zero usage).
      await reservations.finalize({
        attemptId: event.attemptId,
        outcome: event.outcome,
        measurementSource: event.usage.measurementSource,
        finalizedRequests: 1,
        finalizedInputTokens: usageUnavailable ? null : (event.usage.inputTokens ?? null),
        finalizedOutputTokens: usageUnavailable ? null : (event.usage.outputTokens ?? null),
        finalizedTotalTokens: usageUnavailable ? null : (event.usage.totalTokens ?? null),
      });
    } catch (error) {
      this.logger.warn('quota-reservation-finalize-failed', {
        feature: event.feature,
        outcome: event.outcome,
        reason: error instanceof Error ? error.name : 'unknown',
      });
      try {
        const reservations = new AiQuotaReservationsRepository(this.db);
        await reservations.markUncertain(event.attemptId);
      } catch {
        // Best-effort.
      }
    }
  }

  async markUncertain(attemptId: string): Promise<void> {
    try {
      const reservations = new AiQuotaReservationsRepository(this.db);
      await reservations.markUncertain(attemptId);
    } catch (error) {
      this.logger.warn('quota-reservation-uncertain-failed', {
        reason: error instanceof Error ? error.name : 'unknown',
      });
    }
  }
}

function pickPrimaryWindow(
  quotas: readonly EntitlementQuotaLimit[],
): EntitlementQuotaLimit['window'] {
  if (quotas.some((q) => q.window === 'day')) {
    return 'day';
  }
  return quotas[0]?.window ?? 'day';
}

async function assertQuotaHeadroom(options: {
  readonly reservations: AiQuotaReservationsRepository;
  readonly limit: EntitlementQuotaLimit;
  readonly userId: string;
  readonly capability: EntitlementCapability;
  readonly reservedOutputTokens?: number;
  readonly now: Date;
}): Promise<void> {
  const { limit, reservations, userId, capability, now } = options;
  if (limit.scope === 'capability' && limit.capability !== capability) {
    return;
  }
  const bounds = utcWindowBounds(limit.window, now);
  const featureFilter =
    limit.scope === 'capability' ? (limit.capability ?? capability) : undefined;

  if (limit.metric === 'request_attempts') {
    const used = await reservations.sumRequestAttemptsInWindow({
      userId,
      windowStart: bounds.start,
      windowEnd: bounds.end,
      feature: featureFilter,
    });
    if (used + 1 > limit.limit) {
      throw new ApiError(
        'QUOTA_EXCEEDED',
        'Your account has reached its request allowance for this period.',
        {
          details: [
            { path: 'metric', message: 'request_attempts' },
            { path: 'limit', message: String(limit.limit) },
            { path: 'used', message: String(used) },
            { path: 'resetAt', message: bounds.end.toISOString() },
          ],
        },
      );
    }
    return;
  }

  if (limit.metric === 'output_tokens') {
    const reserve = options.reservedOutputTokens ?? 0;
    const used = await reservations.sumOutputTokensInWindow({
      userId,
      windowStart: bounds.start,
      windowEnd: bounds.end,
      feature: featureFilter,
    });
    if (used + reserve > limit.limit) {
      throw new ApiError(
        'QUOTA_EXCEEDED',
        'Your account has reached its output-token allowance for this period.',
        {
          details: [
            { path: 'metric', message: 'output_tokens' },
            { path: 'limit', message: String(limit.limit) },
            { path: 'used', message: String(used) },
            { path: 'resetAt', message: bounds.end.toISOString() },
          ],
        },
      );
    }
  }
}
