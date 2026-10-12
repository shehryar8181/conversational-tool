import type { FastifyInstance, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';

import type { ApiConfig } from '../config/api-config.js';
import { ApiError } from '../errors/api-error.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function hasCookieHeader(request: FastifyRequest): boolean {
  const cookie = request.headers.cookie;
  return typeof cookie === 'string' && cookie.trim().length > 0;
}

function resolveRequestOrigin(request: FastifyRequest): string | null {
  const origin = request.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    return origin.trim();
  }
  const referer = request.headers.referer;
  if (typeof referer === 'string' && referer.trim()) {
    try {
      return new URL(referer).origin;
    } catch {
      return null;
    }
  }
  return null;
}

function isAuthRoute(url: string): boolean {
  return url.startsWith('/api/v1/auth/') || url === '/api/v1/auth';
}

/**
 * Defense-in-depth for cookie-authenticated mutations (M49).
 * Better Auth already enforces CSRF/origin on `/api/v1/auth/*`.
 * Browser SameSite=lax reduces classic CSRF; this rejects untrusted Origins
 * when a session cookie is present on state-changing API routes.
 */
export async function registerCookieCsrfGuard(
  app: FastifyInstance,
  config: ApiConfig,
): Promise<void> {
  const allowlist = new Set([...config.corsOrigins, ...config.auth.trustedOrigins]);

  app.addHook('onRequest', async (request, reply) => {
    if (SAFE_METHODS.has(request.method)) {
      return;
    }
    if (!hasCookieHeader(request)) {
      return;
    }
    if (isAuthRoute(request.url.split('?')[0] ?? request.url)) {
      return;
    }

    const origin = resolveRequestOrigin(request);
    if (!origin) {
      // Fastify inject / non-browser tooling often omit Origin.
      // Fail closed in production; allow missing Origin in development/test.
      if (config.environment === 'production') {
        const error = new ApiError(
          'FORBIDDEN',
          'Cross-site request rejected: missing Origin for cookie-authenticated mutation.',
        );
        return reply.status(error.statusCode).send(error.toResponse(request.id));
      }
      return;
    }

    if (!allowlist.has(origin)) {
      const error = new ApiError(
        'FORBIDDEN',
        'Cross-site request rejected: Origin is not in the trusted allowlist.',
      );
      return reply.status(error.statusCode).send(error.toResponse(request.id));
    }
  });
}

export const cookieCsrfPlugin = fp(registerCookieCsrfGuard, {
  name: 'cookie-csrf-guard',
});
