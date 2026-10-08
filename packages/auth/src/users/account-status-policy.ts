export type AccountStatus = 'ACTIVE' | 'DISABLED';

export interface AccountStatusFields {
  status: AccountStatus;
  deletedAt: Date | null;
}

/**
 * Authoritative account eligibility for authentication.
 * ACTIVE + deleted_at IS NULL may authenticate; DISABLED or soft-deleted must not.
 */
export function isAccountEligibleForAuth(account: AccountStatusFields): boolean {
  return account.status === 'ACTIVE' && account.deletedAt === null;
}

export function accountRejectionReason(
  account: AccountStatusFields,
): 'disabled' | 'deleted' | null {
  if (account.deletedAt !== null) {
    return 'deleted';
  }
  if (account.status === 'DISABLED') {
    return 'disabled';
  }
  return null;
}
