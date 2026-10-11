import type { DesktopConfig } from '../config/desktop-config.js';
import { getDesktopAuthSession } from '../auth/auth-session.js';
import { mainLogger } from '../lib/logger.js';
import {
  desktopPersonalizationPreferenceSchema,
  desktopProfessionalProfileSchema,
  desktopUpsertProfessionalProfileSchema,
} from '../../shared/validation/professional-profile-schemas.js';
import type {
  ProfessionalProfile,
  ProfessionalProfileDeleteResult,
  ProfessionalProfileGetResult,
  ProfessionalProfileMutationResult,
  UpsertProfessionalProfileInput,
} from '../../shared/types/professional-profile-types.js';

const REQUEST_TIMEOUT_MS = 15_000;

async function apiFetch(
  config: DesktopConfig,
  options: {
    method: 'GET' | 'PUT' | 'PATCH' | 'DELETE';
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

    return {
      ok: response.ok,
      status: response.status,
      bodyText: await response.text(),
    };
  } catch (error) {
    mainLogger.warn('Desktop professional-profile request failed', {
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

function failureMessage(response: {
  status: number;
  bodyText: string;
  networkError?: boolean;
}): string {
  if (response.networkError) {
    return 'Unable to reach the API. Check that the server is running.';
  }
  if (response.status === 401) {
    return 'Sign in again to manage your professional profile.';
  }
  try {
    const json = JSON.parse(response.bodyText) as {
      error?: { message?: string; details?: { field?: string; message?: string }[] };
    };
    if (json.error?.message) {
      return json.error.message;
    }
  } catch {
    // ignore
  }
  return 'Unable to update professional profile.';
}

function fieldErrorsFromResponse(bodyText: string): Record<string, string> | undefined {
  try {
    const json = JSON.parse(bodyText) as {
      error?: { details?: { path?: string; field?: string; message?: string }[] };
    };
    const details = json.error?.details;
    if (!details?.length) {
      return undefined;
    }
    const out: Record<string, string> = {};
    for (const detail of details) {
      const key = detail.path || detail.field;
      if (key && detail.message) {
        out[key] = detail.message;
      }
    }
    return Object.keys(out).length > 0 ? out : undefined;
  } catch {
    return undefined;
  }
}

export async function getProfessionalProfile(
  config: DesktopConfig,
): Promise<ProfessionalProfileGetResult> {
  const response = await apiFetch(config, {
    method: 'GET',
    path: `${config.apiV1Prefix}/me/professional-profile`,
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  try {
    const json = JSON.parse(response.bodyText) as { data?: unknown };
    const data = json.data as {
      profile?: unknown;
      personalizationEnabled?: boolean;
    } | null;
    if (!data || data.profile === null || data.profile === undefined) {
      return {
        ok: true,
        profile: null,
        personalizationEnabled: data?.personalizationEnabled === true ? true : false,
      };
    }
    const parsed = desktopProfessionalProfileSchema.safeParse(data.profile);
    if (!parsed.success) {
      return { ok: false, message: 'Unexpected professional profile response.' };
    }
    return {
      ok: true,
      profile: parsed.data as ProfessionalProfile,
      personalizationEnabled: parsed.data.personalizationEnabled,
    };
  } catch {
    return { ok: false, message: 'Unexpected professional profile response.' };
  }
}

export async function saveProfessionalProfile(
  config: DesktopConfig,
  input: UpsertProfessionalProfileInput,
): Promise<ProfessionalProfileMutationResult> {
  const validated = desktopUpsertProfessionalProfileSchema.safeParse(input);
  if (!validated.success) {
    return { ok: false, message: 'Profile validation failed. Check field lengths and lists.' };
  }
  const response = await apiFetch(config, {
    method: 'PUT',
    path: `${config.apiV1Prefix}/me/professional-profile`,
    body: validated.data as Record<string, unknown>,
  });
  if (!response.ok) {
    return {
      ok: false,
      message: failureMessage(response),
      fieldErrors: fieldErrorsFromResponse(response.bodyText),
    };
  }
  try {
    const json = JSON.parse(response.bodyText) as { data?: { profile?: unknown } };
    const parsed = desktopProfessionalProfileSchema.safeParse(json.data?.profile);
    if (!parsed.success) {
      return { ok: false, message: 'Unexpected professional profile response.' };
    }
    return { ok: true, profile: parsed.data as ProfessionalProfile };
  } catch {
    return { ok: false, message: 'Unexpected professional profile response.' };
  }
}

export async function setProfessionalProfilePersonalization(
  config: DesktopConfig,
  personalizationEnabled: boolean,
): Promise<ProfessionalProfileMutationResult> {
  const validated = desktopPersonalizationPreferenceSchema.safeParse({ personalizationEnabled });
  if (!validated.success) {
    return { ok: false, message: 'Invalid personalization preference.' };
  }
  const response = await apiFetch(config, {
    method: 'PATCH',
    path: `${config.apiV1Prefix}/me/professional-profile/personalization`,
    body: validated.data,
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  try {
    const json = JSON.parse(response.bodyText) as { data?: { profile?: unknown } };
    const parsed = desktopProfessionalProfileSchema.safeParse(json.data?.profile);
    if (!parsed.success) {
      return { ok: false, message: 'Unexpected professional profile response.' };
    }
    return { ok: true, profile: parsed.data as ProfessionalProfile };
  } catch {
    return { ok: false, message: 'Unexpected professional profile response.' };
  }
}

export async function deleteProfessionalProfile(
  config: DesktopConfig,
): Promise<ProfessionalProfileDeleteResult> {
  const response = await apiFetch(config, {
    method: 'DELETE',
    path: `${config.apiV1Prefix}/me/professional-profile`,
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  try {
    const json = JSON.parse(response.bodyText) as { data?: { deleted?: boolean } };
    return { ok: true, deleted: Boolean(json.data?.deleted) };
  } catch {
    return { ok: false, message: 'Unexpected professional profile delete response.' };
  }
}
