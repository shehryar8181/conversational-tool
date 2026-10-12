import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { parseRequest } from '../../lib/validate.js';
import { DeviceService } from './device-service.js';
import {
  deviceHeartbeatSchema,
  deviceIdParamsSchema,
  registerDeviceSchema,
  updateDeviceSchema,
} from './device-schemas.js';

export async function registerDeviceRoutes(app: FastifyInstance): Promise<void> {
  const service = new DeviceService(app.appContext.database.db, app.appContext.logger);

  app.get(
    '/devices',
    {
      schema: {
        tags: ['devices'],
        summary: 'List registered devices',
        description: 'Returns devices belonging to the authenticated user.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const devices = await service.list(identity.userId);
      return { data: { devices } };
    },
  );

  app.post(
    '/devices',
    {
      schema: {
        tags: ['devices'],
        summary: 'Register a device',
        description:
          'Registers or refreshes a client installation. Idempotent per clientInstanceId.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const body = parseRequest(registerDeviceSchema, request.body);
      const device = await service.register(identity.userId, body);
      return { data: device };
    },
  );

  app.patch(
    '/devices/:deviceId',
    {
      schema: {
        tags: ['devices'],
        summary: 'Update device metadata',
        description: 'Updates allowlisted metadata for an owned active device.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = parseRequest(deviceIdParamsSchema, request.params);
      const body = parseRequest(updateDeviceSchema, request.body);
      const device = await service.update(identity.userId, params.deviceId, body);
      return { data: device };
    },
  );

  app.post(
    '/devices/:deviceId/heartbeat',
    {
      schema: {
        tags: ['devices'],
        summary: 'Device heartbeat',
        description: 'Updates lastSeenAt (and optional appVersion) for an owned active device.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = parseRequest(deviceIdParamsSchema, request.params);
      const body = parseRequest(deviceHeartbeatSchema, request.body ?? {});
      const device = await service.heartbeat(identity.userId, params.deviceId, body);
      return { data: { ok: true, device } };
    },
  );

  app.post(
    '/devices/:deviceId/revoke',
    {
      schema: {
        tags: ['devices'],
        summary: 'Revoke a device',
        description:
          'Marks a device as revoked. Idempotent. Does not revoke unbound browser sessions.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = parseRequest(deviceIdParamsSchema, request.params);
      const device = await service.revoke(identity.userId, params.deviceId);
      return { data: device };
    },
  );
}
