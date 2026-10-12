import type { FastifyInstance } from 'fastify';

import { capabilityIsAllowed, isEntitlementCapability } from '@project/billing';

import { ApiError } from '../../errors/api-error.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { createQuotaAdmissionService } from './create-quota-admission.js';

/**
 * Read-only view of the authenticated account's effective entitlements.
 * Does not accept client-supplied policy keys or limits.
 */
export async function registerEntitlementRoutes(app: FastifyInstance): Promise<void> {
  const admission = createQuotaAdmissionService({
    db: app.appContext.database.db,
    logger: app.appContext.logger,
  });

  app.get(
    '/me/entitlements',
    {
      schema: {
        tags: ['entitlements'],
        summary: 'Get effective entitlement summary for the signed-in account',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const policy = await admission.resolveEffectivePolicy(identity.userId);
      const capabilities = (
        [
          'question_detection',
          'answer_generation',
          'vision_understanding',
          'screen_coding',
          'screen_debugging',
          'translation',
          'suggested_reply',
          'resume_extraction',
          'realtime_transcription',
        ] as const
      ).map((capability) => ({
        capability,
        allowed: isEntitlementCapability(capability)
          ? capabilityIsAllowed(policy, capability)
          : false,
      }));

      return {
        data: {
          policyKey: policy.key,
          policyName: policy.name,
          capabilities,
          quotas: policy.quotas.map((quota) => ({
            metric: quota.metric,
            window: quota.window,
            limit: quota.limit,
            scope: quota.scope,
            capability: quota.capability ?? null,
          })),
        },
      };
    },
  );
}
