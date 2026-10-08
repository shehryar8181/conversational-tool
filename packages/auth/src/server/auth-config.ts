import type { AuthConfig } from '@project/config';

/** Public constants for authentication policy documentation and tests. */
export const AUTH_BASE_PATH = '/api/v1/auth';

export const AUTH_PASSWORD_POLICY = {
  minLength: 12,
  maxLength: 128,
} as const;

export const AUTH_SESSION_DEFAULTS = {
  lifetimeSeconds: 60 * 60 * 24 * 7,
  updateAgeSeconds: 60 * 60 * 24,
} as const;

export function resolveAuthCookieSecure(
  environment: 'development' | 'test' | 'production',
  override?: boolean,
): boolean {
  if (override !== undefined) {
    return override;
  }
  return environment === 'production';
}

export function assertProductionEmailPolicy(config: AuthConfig, emailSenderName: string): void {
  if (!config.requireEmailVerification) {
    throw new Error('Production authentication requires email verification.');
  }
  if (!config.emailDeliveryEnabled) {
    throw new Error('Production authentication requires email delivery.');
  }
  if (emailSenderName === 'unavailable') {
    throw new Error(
      'Production authentication requires a real AuthEmailSender. The unavailable sender cannot be used.',
    );
  }
}
