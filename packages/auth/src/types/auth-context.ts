import type { AuthConfig } from '@project/config';
import type { AppDatabase } from '@project/db';

import type { AuthEmailSender } from '../email/auth-email-sender.js';
import type { AuthIdentity, AuthUserProjection } from '../users/auth-user-projection.js';

export interface CreateAuthOptions {
  db: AppDatabase;
  config: AuthConfig;
  emailSender: AuthEmailSender;
  /** When true, cookies use Secure attribute (production HTTPS). */
  useSecureCookies?: boolean;
  /** Override NODE_ENV-style environment for cookie/rate-limit behavior. */
  environment?: 'development' | 'test' | 'production';
}

export interface AuthSessionResult {
  sessionId: string;
  user: AuthUserProjection;
  expiresAt: Date;
}

export type { AuthIdentity, AuthUserProjection, AuthConfig };
