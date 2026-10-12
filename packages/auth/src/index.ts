export {
  AUTH_BASE_PATH,
  AUTH_PASSWORD_POLICY,
  AUTH_SESSION_DEFAULTS,
} from './server/auth-config.js';
export { clearAuthInstance, getAuthInstance, setAuthInstance } from './server/auth-instance.js';
export { createAuth, type AuthInstance } from './server/create-auth.js';

export { getAuthSession, type AuthHeadersInput } from './sessions/get-auth-session.js';
export {
  isAuthSessionActive,
  type SessionActivityCheckResult,
} from './sessions/is-auth-session-active.js';
export { requireAuthSession } from './sessions/require-auth-session.js';

export {
  revokeAllAuthSessions,
  revokeCurrentAuthSession,
} from './sessions/revoke-auth-sessions.js';
export {
  listSafeAuthSessions,
  projectSafeSession,
  revokeAuthSessionById,
  revokeOtherAuthSessions,
  type RevokeAuthSessionByIdResult,
  type SafeAuthSessionProjection,
} from './sessions/manage-auth-sessions.js';
export {
  listSafeAuthSessionsForUser,
  revokeAllAuthSessionsForUser,
  revokeAuthSessionForUserById,
} from './sessions/admin-manage-auth-sessions.js';

export type { AuthEmailMessage, AuthEmailMessageType } from './email/auth-email-message.js';
export type { AuthEmailSender } from './email/auth-email-sender.js';
export { FakeEmailSender } from './email/fake-email-sender.js';
export { UnavailableEmailSender } from './email/unavailable-email-sender.js';

export { AuthError, type AuthErrorCode } from './errors/auth-error.js';

export {
  accountRejectionReason,
  isAccountEligibleForAuth,
  type AccountStatus,
  type AccountStatusFields,
} from './users/account-status-policy.js';
export {
  toAuthUserProjection,
  type AuthIdentity,
  type AuthUserProjection,
} from './users/auth-user-projection.js';
export { normalizeEmail } from './users/normalize-email.js';

export type { AuthSessionResult, CreateAuthOptions } from './types/auth-context.js';

export { buildAuthFetchRequest, forwardAuthResponse } from './http/forward-auth-response.js';

export { fromNodeHeaders } from 'better-auth/node';

/** @deprecated Use AuthIdentity / getAuthSession instead. Kept for M1 type compatibility. */
export type { AuthProvider, AuthSession, AuthSubject } from './session-types.js';
