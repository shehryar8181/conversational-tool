import type { DesktopAuthUser } from '../../shared/types/auth-types.js';
import { desktopAuthUserSchema } from '../../shared/validation/auth-schemas.js';
import type { DesktopConfig } from '../config/desktop-config.js';
import { mainLogger } from '../lib/logger.js';
import { getDesktopAuthSession } from './auth-session.js';
import { mapAuthFailure } from './map-auth-error.js';

const REQUEST_TIMEOUT_MS = 15_000;

export interface AuthClientFailure {
  readonly ok: false;
  readonly errorCode: NonNullable<ReturnType<typeof mapAuthFailure>['errorCode']>;
  readonly message: string;
}

export interface AuthClientSuccess<T> {
  readonly ok: true;
  readonly data: T;
}

export type AuthClientResult<T> = AuthClientSuccess<T> | AuthClientFailure;

export async function signInWithEmailPassword(
  config: DesktopConfig,
  input: { email: string; password: string },
): Promise<AuthClientResult<DesktopAuthUser>> {
  const response = await authFetch(config, {
    method: 'POST',
    path: `${config.authBasePath}/sign-in/email`,
    body: {
      email: input.email,
      password: input.password,
    },
  });

  if (!response.ok) {
    return toFailure(response);
  }

  const profile = await getAuthenticatedProfile(config);
  if (!profile.ok) {
    return profile;
  }
  if (!profile.data) {
    return {
      ok: false,
      errorCode: 'UNEXPECTED',
      message: 'Sign-in succeeded but no authenticated profile was available.',
    };
  }
  return { ok: true, data: profile.data };
}

export async function signOut(config: DesktopConfig): Promise<AuthClientResult<null>> {
  const response = await authFetch(config, {
    method: 'POST',
    path: `${config.authBasePath}/sign-out`,
    body: {},
  });

  if (!response.ok && response.status !== 401) {
    return toFailure(response);
  }

  return { ok: true, data: null };
}

export async function getAuthenticatedProfile(
  config: DesktopConfig,
): Promise<AuthClientResult<DesktopAuthUser | null>> {
  const response = await authFetch(config, {
    method: 'GET',
    path: `${config.apiV1Prefix}/me`,
  });

  if (response.status === 401) {
    return { ok: true, data: null };
  }

  if (!response.ok) {
    return toFailure(response);
  }

  try {
    const json = JSON.parse(response.bodyText) as { data?: unknown };
    const parsed = desktopAuthUserSchema.safeParse(normalizeProfile(json.data));
    if (!parsed.success) {
      return {
        ok: false,
        errorCode: 'SERVER',
        message: 'The authentication service returned an unexpected profile response.',
      };
    }
    return { ok: true, data: parsed.data };
  } catch {
    return {
      ok: false,
      errorCode: 'SERVER',
      message: 'The authentication service returned an unexpected profile response.',
    };
  }
}

async function authFetch(
  config: DesktopConfig,
  options: {
    method: 'GET' | 'POST';
    path: string;
    body?: Record<string, unknown>;
  },
): Promise<{ ok: boolean; status: number; bodyText: string; networkError?: boolean }> {
  const url = `${config.apiOrigin}${options.path}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const authSession = getDesktopAuthSession();

  try {
    const headers: Record<string, string> = {
      accept: 'application/json',
      origin: config.authRequestOrigin,
    };
    if (options.body !== undefined) {
      headers['content-type'] = 'application/json';
    }

    const response = await authSession.fetch(url, {
      method: options.method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
      credentials: 'include',
    });

    const bodyText = await response.text();
    return {
      ok: response.ok,
      status: response.status,
      bodyText,
    };
  } catch (error) {
    mainLogger.warn('Desktop auth request failed', {
      path: options.path,
      reason: error instanceof Error ? error.name : 'unknown',
    });
    return {
      ok: false,
      status: 0,
      bodyText: '',
      networkError: true,
    };
  } finally {
    clearTimeout(timeout);
  }
}

function toFailure(response: {
  status: number;
  bodyText: string;
  networkError?: boolean;
}): AuthClientFailure {
  const mapped = mapAuthFailure(response);
  return {
    ok: false,
    errorCode: mapped.errorCode ?? 'UNEXPECTED',
    message: mapped.message,
  };
}

function normalizeProfile(data: unknown): unknown {
  if (!data || typeof data !== 'object') {
    return data;
  }
  const record = data as Record<string, unknown>;
  return {
    id: record.id,
    email: record.email,
    displayName: record.displayName ?? null,
    emailVerified: record.emailVerified,
  };
}
