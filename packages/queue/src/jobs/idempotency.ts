/**
 * Architectural helper for future idempotent jobs.
 *
 * Background jobs are at-least-once. The same logical task repeated must not
 * create unintended duplicate permanent side effects.
 *
 * M4 does not implement a universal idempotency store or distributed locks.
 */
export interface IdempotencyHint {
  /** Stable logical operation key chosen by the domain job */
  idempotencyKey?: string;
}

export function assertIdempotencyDocumented(_hint?: IdempotencyHint): void {
  // Intentionally empty — documents the extension point for future milestones.
}
