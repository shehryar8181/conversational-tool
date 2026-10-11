import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { parseRequest } from '../../lib/validate.js';
import {
  personalizationPreferenceSchema,
  upsertProfessionalProfileSchema,
} from './professional-profile-schemas.js';
import { ProfessionalProfileService } from './professional-profile-service.js';

export async function registerProfessionalProfileRoutes(app: FastifyInstance): Promise<void> {
  const service = new ProfessionalProfileService(app.appContext.database.db);

  app.get(
    '/me/professional-profile',
    {
      schema: {
        tags: ['professional-profile'],
        summary: 'Get current professional context profile',
        description:
          'Returns the authenticated user professional profile, or an empty absence payload.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const data = await service.getForUser(identity.userId);
      return { data };
    },
  );

  app.put(
    '/me/professional-profile',
    {
      schema: {
        tags: ['professional-profile'],
        summary: 'Create or update professional context profile',
        description: 'Upserts allowlisted professional context fields for the authenticated user.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const body = parseRequest(upsertProfessionalProfileSchema, request.body);
      const profile = await service.upsertForUser(identity.userId, body);
      return { data: { profile } };
    },
  );

  app.patch(
    '/me/professional-profile/personalization',
    {
      schema: {
        tags: ['professional-profile'],
        summary: 'Update profile personalization preference',
        description:
          'Enables or disables use of professional profile facts in AI answer generation.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const body = parseRequest(personalizationPreferenceSchema, request.body);
      const profile = await service.setPersonalization(identity.userId, body);
      return { data: { profile } };
    },
  );

  app.delete(
    '/me/professional-profile',
    {
      schema: {
        tags: ['professional-profile'],
        summary: 'Delete professional context profile',
        description: 'Permanently deletes the authenticated user professional profile.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const result = await service.deleteForUser(identity.userId);
      return { data: result };
    },
  );
}
