import helmet from '@fastify/helmet';
import type { FastifyInstance } from 'fastify';

/**
 * Baseline security headers for a JSON API.
 * Avoids a restrictive HTML-oriented CSP that would not apply to API responses.
 */
export async function registerSecurityHeaders(app: FastifyInstance): Promise<void> {
  await app.register(helmet, {
    global: true,
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
    referrerPolicy: { policy: 'no-referrer' },
    frameguard: { action: 'deny' },
    hsts: false,
    xssFilter: true,
    noSniff: true,
  });
}
