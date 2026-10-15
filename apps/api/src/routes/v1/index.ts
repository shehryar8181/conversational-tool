import type { FastifyInstance } from 'fastify';

import { registerAccountRoutes } from '../../modules/account/index.js';
import { registerBillingRoutes } from '../../modules/billing/index.js';
import { registerAdminObservabilityRoutes } from '../../modules/admin-observability/admin-observability-routes.js';
import { registerPrivacyRoutes } from '../../modules/privacy/index.js';
import {
  registerAdminAuditRoutes,
  registerAdminRoutes,
} from '../../modules/admin/index.js';
import { registerAdminSupportRoutes } from '../../modules/admin-support/index.js';
import { registerAdminUserManagementRoutes } from '../../modules/admin-users/index.js';
import { registerConversationHistoryRoutes } from '../../modules/conversation-history/index.js';
import { registerDeviceRoutes } from '../../modules/devices/index.js';
import {
  registerAdminProductAnalyticsRoutes,
  registerProductAnalyticsRoutes,
} from '../../modules/product-analytics/index.js';
import { registerProfessionalProfileRoutes } from '../../modules/professional-profile/index.js';
import { registerResumeImportRoutes } from '../../modules/resume-import/index.js';
import { registerLanguageBarrierRoutes } from '../../modules/language-barrier/index.js';
import { registerScreenVisionRoutes } from '../../modules/screen-vision/index.js';
import { registerSessionRoutes } from '../../modules/sessions/index.js';
import { registerEntitlementRoutes } from '../../modules/entitlements/index.js';
import { registerFeatureFlagRoutes } from '../../modules/feature-flags/index.js';
import { registerModelRoutingRoutes } from '../../modules/model-routing/index.js';
import { registerPromptManagementRoutes } from '../../modules/prompts/index.js';
import {
  registerAdminUsageRoutes,
  registerUsageRoutes,
} from '../../modules/usage/index.js';
import { registerWorkspaceRoutes } from '../../modules/workspaces/index.js';
import { API_V1_PREFIX } from './route-context.js';

/**
 * Versioned API boundary (customer + admin routes).
 * Admin authorization is applied only under /admin — not globally.
 */
export async function registerV1Routes(app: FastifyInstance): Promise<void> {
  await app.register(
    async (v1) => {
      v1.get(
        '/',
        {
          schema: {
            tags: ['infrastructure'],
            summary: 'API v1 root',
            description: 'Versioned API boundary for customer account and device routes.',
            response: {
              200: {
                type: 'object',
                required: ['data'],
                properties: {
                  data: {
                    type: 'object',
                    required: ['version', 'status'],
                    properties: {
                      version: { type: 'string' },
                      status: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
        async () => ({
          data: {
            version: 'v1',
            status: 'ready',
          },
        }),
      );

      await registerAccountRoutes(v1);
      await registerBillingRoutes(v1);
      await registerPrivacyRoutes(v1);
      await registerProductAnalyticsRoutes(v1);
      await registerProfessionalProfileRoutes(v1);
      await registerResumeImportRoutes(v1);
      await registerUsageRoutes(v1);
      await registerEntitlementRoutes(v1);
      await registerFeatureFlagRoutes(v1);
      await registerConversationHistoryRoutes(v1);
      await registerScreenVisionRoutes(v1);
      await registerLanguageBarrierRoutes(v1);
      await registerWorkspaceRoutes(v1);
      await registerSessionRoutes(v1);
      await registerDeviceRoutes(v1);
      await registerAdminRoutes(v1);
      await registerAdminObservabilityRoutes(v1);
      await registerAdminAuditRoutes(v1);
      await registerAdminSupportRoutes(v1);
      await registerAdminUserManagementRoutes(v1);
      await registerAdminUsageRoutes(v1);
      await registerAdminProductAnalyticsRoutes(v1);
      await registerPromptManagementRoutes(v1);
      await registerModelRoutingRoutes(v1);
    },
    { prefix: API_V1_PREFIX },
  );
}
