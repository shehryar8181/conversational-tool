/**
 * Process-local in-flight / short-TTL coalescing for AI HTTP operations (M54).
 *
 * Keys must be user-scoped operation identifiers (e.g. scope:userId:requestId).
 * Never put prompt text, screenshots, transcripts, or other sensitive content in keys.
 *
 * - Concurrent callers of the same key share one execution (one provider attempt).
 * - Successful results may be reused briefly for safe client retries of the same
 *   logical requestId without a second paid call.
 * - Failures are shared with in-flight waiters but are not retained for later calls.
 * - Does not replace M37 metering: the single shared execution still records usage.
 */

export interface AiRequestCoalescerOptions {
  /** How long a successful result may be reused for the same key. Default 60s. */
  readonly successTtlMs?: number;
  /** Soft cap on retained successful entries; oldest expire first. Default 512. */
  readonly maxEntries?: number;
}

export interface AiRequestCoalesceOutcome<T> {
  readonly value: T;
  /** True when this caller reused an in-flight or short-TTL successful result. */
  readonly coalesced: boolean;
}

interface SuccessEntry<T> {
  readonly value: T;
  readonly expiresAt: number;
}

export function createAiRequestCoalescer(options: AiRequestCoalescerOptions = {}) {
  const successTtlMs = Math.max(0, options.successTtlMs ?? 60_000);
  const maxEntries = Math.max(1, options.maxEntries ?? 512);
  const inflight = new Map<string, Promise<unknown>>();
  const successes = new Map<string, SuccessEntry<unknown>>();

  function prune(now: number): void {
    for (const [key, entry] of successes) {
      if (entry.expiresAt <= now) {
        successes.delete(key);
      }
    }
    while (successes.size > maxEntries) {
      const oldest = successes.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      successes.delete(oldest);
    }
  }

  return {
    async run<T>(
      key: string,
      execute: () => Promise<T>,
      now = Date.now(),
    ): Promise<AiRequestCoalesceOutcome<T>> {
      if (!key || key.length > 512) {
        throw new Error('AI request coalesce key is missing or too long.');
      }

      prune(now);

      const cached = successes.get(key) as SuccessEntry<T> | undefined;
      if (cached && cached.expiresAt > now) {
        return { value: cached.value, coalesced: true };
      }

      const existing = inflight.get(key) as Promise<T> | undefined;
      if (existing) {
        const value = await existing;
        return { value, coalesced: true };
      }

      const pending = execute();
      inflight.set(key, pending as Promise<unknown>);
      try {
        const value = await pending;
        if (successTtlMs > 0) {
          successes.set(key, { value, expiresAt: now + successTtlMs });
          prune(Date.now());
        }
        return { value, coalesced: false };
      } finally {
        inflight.delete(key);
      }
    },

    /** Test helper */
    reset(): void {
      inflight.clear();
      successes.clear();
    },

    /** Test helper */
    size(): { inflight: number; successes: number } {
      return { inflight: inflight.size, successes: successes.size };
    },
  };
}

export type AiRequestCoalescer = ReturnType<typeof createAiRequestCoalescer>;

export function aiRequestCoalesceKey(
  scope: string,
  userId: string,
  requestId: string,
): string {
  return `${scope}:${userId}:${requestId}`;
}
