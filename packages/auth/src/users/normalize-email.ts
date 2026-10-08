/**
 * Canonical email normalization for authentication identities.
 * - trim surrounding whitespace
 * - lowercase
 * No provider-specific alias merging (dots / plus-addressing).
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
