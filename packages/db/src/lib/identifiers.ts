import { randomUUID } from 'node:crypto';

/**
 * Application-generated UUID v4 identifiers.
 * See docs/decisions/0003-database-id-strategy.md.
 */
export function createId(): string {
  return randomUUID();
}
