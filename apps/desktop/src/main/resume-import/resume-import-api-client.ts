import type { DesktopConfig } from '../config/desktop-config.js';
import { getDesktopAuthSession } from '../auth/auth-session.js';
import { mainLogger } from '../lib/logger.js';
import type {
  ProfileConflict,
  ResumeImportConfirmResult,
  ResumeImportDiscardResult,
  ResumeImportMutationResult,
  ResumeImportPendingResult,
  ResumeImportRecord,
  ResumeStructuredDraft,
  UploadResumeImportInput,
} from '../../shared/types/resume-import-types.js';

const REQUEST_TIMEOUT_MS = 60_000;

async function apiFetch(
  config: DesktopConfig,
  options: {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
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
    mainLogger.warn('Desktop resume-import request failed', {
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
    return 'Sign in again to import a resume.';
  }
  try {
    const json = JSON.parse(response.bodyText) as { error?: { message?: string } };
    if (json.error?.message) {
      return json.error.message;
    }
  } catch {
    // ignore
  }
  return 'Unable to process the resume import.';
}

function asImport(value: unknown): ResumeImportRecord | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const row = value as ResumeImportRecord;
  if (typeof row.id !== 'string' || typeof row.status !== 'string') {
    return null;
  }
  return row;
}

export async function uploadResumeImport(
  config: DesktopConfig,
  input: UploadResumeImportInput,
): Promise<ResumeImportMutationResult> {
  const response = await apiFetch(config, {
    method: 'POST',
    path: `${config.apiV1Prefix}/me/resume-imports`,
    body: {
      filename: input.filename,
      contentBase64: input.contentBase64,
      declaredMimeType: input.declaredMimeType,
    },
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  try {
    const json = JSON.parse(response.bodyText) as { data?: unknown };
    const record = asImport(json.data);
    if (!record) {
      return { ok: false, message: 'Unexpected resume import response.' };
    }
    return { ok: true, import: record };
  } catch {
    return { ok: false, message: 'Unexpected resume import response.' };
  }
}

export async function getPendingResumeImport(
  config: DesktopConfig,
): Promise<ResumeImportPendingResult> {
  const response = await apiFetch(config, {
    method: 'GET',
    path: `${config.apiV1Prefix}/me/resume-imports/pending`,
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  try {
    const json = JSON.parse(response.bodyText) as { data?: { import?: unknown } };
    if (!json.data || json.data.import === null || json.data.import === undefined) {
      return { ok: true, import: null };
    }
    const record = asImport(json.data.import);
    if (!record) {
      return { ok: false, message: 'Unexpected resume import response.' };
    }
    return { ok: true, import: record };
  } catch {
    return { ok: false, message: 'Unexpected resume import response.' };
  }
}

export async function analyzeResumeImport(
  config: DesktopConfig,
  importId: string,
): Promise<ResumeImportMutationResult> {
  const response = await apiFetch(config, {
    method: 'POST',
    path: `${config.apiV1Prefix}/me/resume-imports/${importId}/analyze`,
    body: { authorizeProviderAnalysis: true },
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  try {
    const json = JSON.parse(response.bodyText) as {
      data?: { import?: unknown; conflicts?: ProfileConflict[] };
    };
    const record = asImport(json.data?.import);
    if (!record) {
      return { ok: false, message: 'Unexpected resume analysis response.' };
    }
    return { ok: true, import: record, conflicts: json.data?.conflicts };
  } catch {
    return { ok: false, message: 'Unexpected resume analysis response.' };
  }
}

export async function updateResumeImportDraft(
  config: DesktopConfig,
  importId: string,
  draft: ResumeStructuredDraft,
): Promise<ResumeImportMutationResult> {
  const response = await apiFetch(config, {
    method: 'PUT',
    path: `${config.apiV1Prefix}/me/resume-imports/${importId}/draft`,
    body: { draft },
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  try {
    const json = JSON.parse(response.bodyText) as {
      data?: { import?: unknown; conflicts?: ProfileConflict[] };
    };
    const record = asImport(json.data?.import);
    if (!record) {
      return { ok: false, message: 'Unexpected resume draft response.' };
    }
    return { ok: true, import: record, conflicts: json.data?.conflicts };
  } catch {
    return { ok: false, message: 'Unexpected resume draft response.' };
  }
}

export async function confirmResumeImport(
  config: DesktopConfig,
  importId: string,
  draft: ResumeStructuredDraft,
  acceptedOverwriteFields?: readonly string[],
): Promise<ResumeImportConfirmResult> {
  const response = await apiFetch(config, {
    method: 'POST',
    path: `${config.apiV1Prefix}/me/resume-imports/${importId}/confirm`,
    body: {
      draft,
      acceptedOverwriteFields: acceptedOverwriteFields ? [...acceptedOverwriteFields] : undefined,
    },
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  try {
    const json = JSON.parse(response.bodyText) as {
      data?: {
        import?: unknown;
        profileSaved?: boolean;
        conflicts?: ProfileConflict[];
      };
    };
    const record = asImport(json.data?.import);
    if (!record) {
      return { ok: false, message: 'Unexpected resume confirm response.' };
    }
    return {
      ok: true,
      import: record,
      profileSaved: Boolean(json.data?.profileSaved),
      conflicts: json.data?.conflicts,
    };
  } catch {
    return { ok: false, message: 'Unexpected resume confirm response.' };
  }
}

export async function discardResumeImport(
  config: DesktopConfig,
  importId: string,
): Promise<ResumeImportDiscardResult> {
  const response = await apiFetch(config, {
    method: 'DELETE',
    path: `${config.apiV1Prefix}/me/resume-imports/${importId}`,
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  try {
    const json = JSON.parse(response.bodyText) as { data?: { discarded?: boolean } };
    return { ok: true, discarded: Boolean(json.data?.discarded) };
  } catch {
    return { ok: false, message: 'Unexpected resume discard response.' };
  }
}
