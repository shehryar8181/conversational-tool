import type { FastifyReply, FastifyRequest } from 'fastify';

import { ApiError } from '../errors/api-error.js';

export interface InMemoryRateLimiterOptions {
  readonly windowMs: number;
  readonly max: number;
}

export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly retryAfterSeconds: number;
}

/**
 * Simple process-local sliding window for abuse resistance (M49).
 * Complements M38 quotas; does not replace them.
 */
export function createInMemoryRateLimiter(options: InMemoryRateLimiterOptions) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  return {
    check(key: string, now = Date.now()): RateLimitDecision {
      const existing = buckets.get(key);
      if (!existing || existing.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + options.windowMs });
        return { allowed: true, retryAfterSeconds: 0 };
      }
      if (existing.count >= options.max) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
        };
      }
      existing.count += 1;
      return { allowed: true, retryAfterSeconds: 0 };
    },
    /** Test helper */
    reset(): void {
      buckets.clear();
    },
  };
}

export type InMemoryRateLimiter = ReturnType<typeof createInMemoryRateLimiter>;

export function createAuthenticatedRateLimitPreHandler(
  limiter: InMemoryRateLimiter,
  scope: string,
) {
  return async function rateLimitPreHandler(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    const userId = request.authIdentity?.userId;
    if (!userId) {
      throw new ApiError('UNAUTHENTICATED');
    }
    const decision = limiter.check(`${scope}:${userId}`);
    if (!decision.allowed) {
      reply.header('Retry-After', String(decision.retryAfterSeconds));
      reply.header('X-Retry-After', String(decision.retryAfterSeconds));
      throw new ApiError('RATE_LIMITED', 'Too many requests. Please try again shortly.');
    }
  };
}
