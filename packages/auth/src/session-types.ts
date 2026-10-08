import type { UserId } from '@project/types';

/**
 * Authentication abstractions only.
 * No provider integration, OAuth, or password handling in M1.
 */
export type AuthSubject = {
  userId: UserId;
};

export interface AuthSession {
  subject: AuthSubject;
  issuedAt: string;
  expiresAt: string;
}

export interface AuthProvider {
  /**
   * Resolve an authenticated session from a credential token.
   * Implementations arrive in later milestones.
   */
  resolveSession(token: string): Promise<AuthSession | null>;
}
