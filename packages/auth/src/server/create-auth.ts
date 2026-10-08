import { randomUUID } from 'node:crypto';

import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { betterAuth } from 'better-auth';

import {
  authAccounts,
  authRateLimits,
  authSessions,
  authVerifications,
  ensurePersonalWorkspaceForUser,
  findUserAuthStatusByEmail,
  findUserAuthStatusById,
  users,
} from '@project/db';

import { AuthError } from '../errors/auth-error.js';
import type { CreateAuthOptions } from '../types/auth-context.js';
import { isAccountEligibleForAuth } from '../users/account-status-policy.js';
import { normalizeEmail } from '../users/normalize-email.js';
import {
  AUTH_BASE_PATH,
  AUTH_PASSWORD_POLICY,
  assertProductionEmailPolicy,
  resolveAuthCookieSecure,
} from './auth-config.js';

async function assertUserMayAuthenticate(
  db: CreateAuthOptions['db'],
  userId: string,
): Promise<void> {
  const account = await findUserAuthStatusById(db, userId);
  if (!account || !isAccountEligibleForAuth(account)) {
    throw new APIError('FORBIDDEN', {
      message: 'Account is not available.',
      code: 'ACCOUNT_UNAVAILABLE',
    });
  }
}

/**
 * Create the single authoritative Better Auth server instance for this process.
 * Uses the shared Drizzle database client — does not open a second connection pool.
 */
export function createAuth(options: CreateAuthOptions): AuthInstance {
  const { db, config, emailSender } = options;
  const environment = options.environment ?? 'development';
  const useSecureCookies = resolveAuthCookieSecure(environment, options.useSecureCookies);

  if (environment === 'production') {
    assertProductionEmailPolicy(config, emailSender.name);
  }

  const auth = betterAuth({
    appName: 'Conversational Tool',
    baseURL: config.baseUrl,
    basePath: AUTH_BASE_PATH,
    secret: config.secret,
    trustedOrigins: config.trustedOrigins,
    database: drizzleAdapter(db, {
      provider: 'pg',
      // Keys must match Better Auth model names (including custom modelName values).
      schema: {
        user: users,
        users,
        session: authSessions,
        auth_sessions: authSessions,
        account: authAccounts,
        auth_accounts: authAccounts,
        verification: authVerifications,
        auth_verifications: authVerifications,
        rateLimit: authRateLimits,
        auth_rate_limits: authRateLimits,
      },
    }),
    user: {
      modelName: 'users',
      fields: {
        name: 'displayName',
        image: 'avatarUrl',
        emailVerified: 'emailVerified',
      },
      additionalFields: {
        status: {
          type: ['ACTIVE', 'DISABLED'],
          required: true,
          defaultValue: 'ACTIVE',
          input: false,
          returned: false,
        },
        deletedAt: {
          type: 'date',
          required: false,
          input: false,
          returned: false,
        },
      },
    },
    session: {
      modelName: 'auth_sessions',
      expiresIn: config.sessionLifetimeSeconds,
      updateAge: config.sessionUpdateAgeSeconds,
      // Allow session listing without requiring a "fresh" session age window.
      freshAge: 0,
      cookieCache: {
        enabled: false,
      },
    },
    account: {
      modelName: 'auth_accounts',
    },
    verification: {
      modelName: 'auth_verifications',
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: config.minPasswordLength ?? AUTH_PASSWORD_POLICY.minLength,
      maxPasswordLength: config.maxPasswordLength ?? AUTH_PASSWORD_POLICY.maxLength,
      requireEmailVerification: config.requireEmailVerification,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        if (!config.emailDeliveryEnabled) {
          throw new AuthError(
            'EMAIL_UNAVAILABLE',
            'Email delivery is not available in this environment.',
          );
        }
        await emailSender.send({
          type: 'password_reset',
          recipient: user.email,
          subject: 'Reset your password',
          text: `Reset your password using this link: ${url}`,
          html: `<p>Reset your password using this link:</p><p><a href="${url}">Reset password</a></p>`,
        });
      },
      onPasswordReset: async ({ user }) => {
        void user;
      },
    },
    emailVerification: {
      sendOnSignUp: config.requireEmailVerification && config.emailDeliveryEnabled,
      sendVerificationEmail: async ({ user, url }) => {
        if (!config.emailDeliveryEnabled) {
          throw new AuthError(
            'EMAIL_UNAVAILABLE',
            'Email delivery is not available in this environment.',
          );
        }
        await emailSender.send({
          type: 'email_verification',
          recipient: user.email,
          subject: 'Verify your email',
          text: `Verify your email using this link: ${url}`,
          html: `<p>Verify your email using this link:</p><p><a href="${url}">Verify email</a></p>`,
        });
      },
    },
    rateLimit: {
      enabled: config.rateLimitEnabled,
      storage: 'database',
      modelName: 'auth_rate_limits',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': {
          window: config.rateLimitSignInWindowSeconds,
          max: config.rateLimitSignInMax,
        },
        '/sign-up/email': {
          window: config.rateLimitSignUpWindowSeconds,
          max: config.rateLimitSignUpMax,
        },
        '/request-password-reset': {
          window: config.rateLimitPasswordResetWindowSeconds,
          max: config.rateLimitPasswordResetMax,
        },
        '/reset-password': {
          window: config.rateLimitPasswordResetWindowSeconds,
          max: config.rateLimitPasswordResetMax,
        },
        '/send-verification-email': {
          window: config.rateLimitPasswordResetWindowSeconds,
          max: config.rateLimitPasswordResetMax,
        },
      },
    },
    advanced: {
      useSecureCookies,
      // Better Auth skips origin checks in test by default; keep CSRF/trusted-origin enforcement on.
      disableOriginCheck: false,
      disableCSRFCheck: false,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: useSecureCookies,
        sameSite: 'lax',
        path: '/',
      },
      database: {
        generateId: () => randomUUID(),
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            return {
              data: {
                ...user,
                email: normalizeEmail(user.email),
              },
            };
          },
          after: async (user) => {
            // Identity may already be committed; provisioning is not atomic with signup.
            // Failures leave the user intact — /api/v1/me reconciles later.
            try {
              await ensurePersonalWorkspaceForUser(db, user.id);
            } catch {
              // Intentional: do not roll back Better Auth user creation.
            }
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            await assertUserMayAuthenticate(db, session.userId);
            return { data: session };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const path = ctx.path ?? '';
        const body = ctx.body as Record<string, unknown> | undefined;

        const emailDependentPath =
          path.includes('request-password-reset') ||
          path.includes('forget-password') ||
          path.includes('send-verification-email');

        // Better Auth may run send* callbacks in the background and still return 200.
        // Reject email-dependent flows up front when delivery is unavailable.
        if (
          emailDependentPath &&
          (!config.emailDeliveryEnabled || emailSender.name === 'unavailable')
        ) {
          throw new APIError('BAD_REQUEST', {
            message: 'Email delivery is not available.',
            code: 'EMAIL_UNAVAILABLE',
          });
        }

        if (
          body &&
          typeof body.email === 'string' &&
          (path.includes('sign-in') ||
            path.includes('sign-up') ||
            path.includes('password-reset') ||
            path.includes('send-verification'))
        ) {
          body.email = normalizeEmail(body.email);
        }

        if (path.includes('change-password') && body) {
          body.revokeOtherSessions = true;
        }

        if (path.includes('sign-in/email') && body && typeof body.email === 'string') {
          const row = await findUserAuthStatusByEmail(db, body.email);
          if (row && !isAccountEligibleForAuth(row)) {
            throw new APIError('FORBIDDEN', {
              message: 'Account is not available.',
              code: 'ACCOUNT_UNAVAILABLE',
            });
          }
        }
      }),
    },
  });

  return auth as AuthInstance;
}

/**
 * Narrow public surface used by the API and session helpers.
 * Avoids exporting non-portable Better Auth internal adapter types.
 */
export interface AuthSessionRecord {
  id: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  expiresAt: Date | string;
  userId: string;
  token: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface AuthInstance {
  handler: (request: Request) => Promise<Response>;
  api: {
    getSession: (input: { headers: Headers }) => Promise<{
      session: { id: string; expiresAt: Date | string; token?: string };
      user: {
        id: string;
        email: string;
        name?: string | null;
        image?: string | null;
        emailVerified: boolean;
      };
    } | null>;
    signOut: (input: { headers: Headers }) => Promise<unknown>;
    revokeSessions: (input: { headers: Headers }) => Promise<unknown>;
    listSessions: (input: { headers: Headers }) => Promise<AuthSessionRecord[]>;
    revokeSession: (input: {
      headers: Headers;
      body: { token: string };
    }) => Promise<{ status: boolean }>;
    revokeOtherSessions: (input: { headers: Headers }) => Promise<{ status: boolean }>;
  };
}
