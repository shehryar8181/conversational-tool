/**
 * All persisted timestamps are UTC Date values.
 * Application/repository layer owns updated_at writes (no DB triggers).
 */
export function utcNow(): Date {
  return new Date();
}
