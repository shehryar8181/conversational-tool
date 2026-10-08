/**
 * Normalize email for identity storage.
 * - trim whitespace
 * - lowercase
 * No provider-specific transformations (dots / plus-addressing).
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
