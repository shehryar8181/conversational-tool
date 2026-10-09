import type { FastifyInstance, FastifyRequest } from 'fastify';
import websocket from '@fastify/websocket';

import { REALTIME_PATH } from '@project/realtime';

import { RealtimeConnectionRegistry } from './connection-registry.js';
import { acceptRealtimeConnection, shutdownRealtimeConnections } from './realtime-handler.js';

export async function registerRealtimeRoutes(app: FastifyInstance): Promise<void> {
  const { config, logger, database, auth } = app.appContext;
  const registry = new RealtimeConnectionRegistry(config.realtime);

  await app.register(websocket, {
    options: {
      maxPayload: config.realtime.maxMessageBytes,
    },
  });

  app.get(
    REALTIME_PATH,
    {
      websocket: true,
      schema: {
        hide: true,
      },
    },
    (socket, request: FastifyRequest) => {
      void acceptRealtimeConnection(socket, request.headers, {
        auth,
        db: database.db,
        config: config.realtime,
        trustedOrigins: config.auth.trustedOrigins,
        logger,
        registry,
      });
    },
  );

  app.addHook('onClose', async () => {
    shutdownRealtimeConnections(registry, logger);
  });
}
