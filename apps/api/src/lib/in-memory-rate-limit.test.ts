import { describe, expect, it } from 'vitest';

import { createInMemoryRateLimiter } from './in-memory-rate-limit.js';

describe('in-memory rate limiter (M49)', () => {
  it('allows requests under the limit and blocks afterward', () => {
    const limiter = createInMemoryRateLimiter({ windowMs: 60_000, max: 2 });
    expect(limiter.check('u1', 1_000).allowed).toBe(true);
    expect(limiter.check('u1', 1_100).allowed).toBe(true);
    const blocked = limiter.check('u1', 1_200);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('isolates keys and resets after the window', () => {
    const limiter = createInMemoryRateLimiter({ windowMs: 1_000, max: 1 });
    expect(limiter.check('a', 0).allowed).toBe(true);
    expect(limiter.check('a', 100).allowed).toBe(false);
    expect(limiter.check('b', 100).allowed).toBe(true);
    expect(limiter.check('a', 1_001).allowed).toBe(true);
  });
});
