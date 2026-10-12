import { createHash } from 'node:crypto';

/**
 * Deterministic 0–99 bucket for account-based percentage rollout.
 * Same flag key + account id always maps to the same bucket for a given algorithm.
 */
export function accountRolloutBucket(flagKey: string, accountId: string): number {
  const digest = createHash('sha256').update(`${flagKey}\0${accountId}`, 'utf8').digest();
  return digest.readUInt32BE(0) % 100;
}

/**
 * Returns true when the account falls within [0, percentage).
 * percentage 0 → always false; 100 → always true.
 */
export function isInPercentageRollout(
  flagKey: string,
  accountId: string,
  percentage: number,
): boolean {
  if (percentage <= 0) {
    return false;
  }
  if (percentage >= 100) {
    return true;
  }
  return accountRolloutBucket(flagKey, accountId) < percentage;
}
