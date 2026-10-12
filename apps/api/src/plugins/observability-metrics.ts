import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';

/**
 * Record bounded HTTP operational metrics (M51).
 * Uses route templates — never raw URLs or user identifiers as labels.
 */
const observabilityMetricsPlugin: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', async (request) => {
    (request as { _obsStartNs?: bigint })._obsStartNs = process.hrtime.bigint();
  });

  app.addHook('onResponse', async (request, reply) => {
    try {
      const metrics = app.appContext.metrics;
      const start = (request as { _obsStartNs?: bigint })._obsStartNs;
      const elapsedMs =
        start !== undefined ? Number(process.hrtime.bigint() - start) / 1e6 : undefined;
      const method = request.method;
      const statusFamily = `${Math.floor(reply.statusCode / 100)}xx`;
      const route =
        typeof request.routeOptions?.url === 'string'
          ? request.routeOptions.url.slice(0, 64)
          : 'unknown';

      metrics.incrementCounter('http.requests', {
        method,
        outcome: statusFamily,
        route,
      });

      if (elapsedMs !== undefined) {
        metrics.observeDurationMs('http.request.duration_ms', elapsedMs, {
          method,
          route,
        });
      }
    } catch {
      // Metrics must never fail the response.
    }
  });
};

export async function registerObservabilityMetrics(app: FastifyInstance): Promise<void> {
  await app.register(fp(observabilityMetricsPlugin));
}
