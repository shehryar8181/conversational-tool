import type { DesktopConfig } from '../config/desktop-config.js';
import { getDesktopAuthSession } from '../auth/auth-session.js';
import { mainLogger } from '../lib/logger.js';
import type {
  LanguageBarrierErrorCode,
  LanguageBarrierSuggestReplyRequest,
  LanguageBarrierSuggestReplyResult,
  LanguageBarrierTranslateRequest,
  LanguageBarrierTranslateResult,
} from '../../shared/types/language-barrier-types.js';

const REQUEST_TIMEOUT_MS = 60_000;

function toErrorCode(status: number, networkError?: boolean): LanguageBarrierErrorCode {
  if (networkError) {
    return 'provider_unavailable';
  }
  if (status === 401) {
    return 'unauthorized';
  }
  if (status === 403) {
    return 'unauthorized';
  }
  if (status === 429) {
    return 'quota_exceeded';
  }
  if (status === 400) {
    return 'unsupported_pair';
  }
  if (status === 408 || status === 504) {
    return 'timeout';
  }
  if (status === 422 || status === 400) {
    return 'invalid_request';
  }
  return 'failed';
}

function failureMessage(status: number, bodyText: string, networkError?: boolean): string {
  if (networkError) {
    return 'Unable to reach the API. Check that the server is running.';
  }
  if (status === 401) {
    return 'Sign in again to use language barrier assistance.';
  }
  try {
    const parsed = JSON.parse(bodyText) as { error?: { code?: string; message?: string } };
    if (parsed.error?.code === 'FEATURE_DISABLED') {
      return 'Language barrier assistance is not currently available.';
    }
    if (parsed.error?.code === 'ENTITLEMENT_DENIED') {
      return 'Your account is not entitled to use language barrier assistance.';
    }
    if (parsed.error?.code === 'QUOTA_EXCEEDED') {
      return 'Your account has reached its usage allowance for this period.';
    }
    if (parsed.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // ignore parse errors below
  }
  if (status === 403) {
    return 'Your account is not entitled to use language barrier assistance.';
  }
  if (status === 429) {
    return 'Your account has reached its usage allowance, or the AI provider rate-limited the request. Try again later.';
  }
  if (status === 400) {
    return 'The selected language pair is not supported by the configured model.';
  }
  return 'Unable to complete language barrier assistance.';
}

export async function translateViaApi(
  config: DesktopConfig,
  input: LanguageBarrierTranslateRequest,
): Promise<LanguageBarrierTranslateResult> {
  const url = `${config.apiOrigin}/api/v1/me/language-barrier/translate`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const authSession = getDesktopAuthSession();

  try {
    const response = await authSession.fetch(url, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        origin: config.authRequestOrigin,
      },
      body: JSON.stringify({
        requestId: input.requestId,
        sourceText: input.sourceText,
        sourceLanguage: input.sourceLanguage ?? null,
        targetLanguage: input.targetLanguage,
        formality: input.formality,
        conversationSessionId: input.conversationSessionId,
        sourceSegmentId: input.sourceSegmentId,
      }),
      signal: controller.signal,
      credentials: 'include',
    });

    const bodyText = await response.text();
    if (!response.ok) {
      mainLogger.warn('Language barrier translate failed', {
        status: response.status,
        requestId: input.requestId,
      });
      return {
        ok: false,
        code: toErrorCode(response.status),
        message: failureMessage(response.status, bodyText),
      };
    }

    let parsed: {
      data?: {
        requestId?: string;
        translationId?: string;
        originalText?: string;
        translatedText?: string;
        sourceLanguage?: string | null;
        targetLanguage?: string;
        ambiguityNote?: string | null;
        status?: 'completed' | 'skipped_same_language';
      };
    };
    try {
      parsed = JSON.parse(bodyText) as typeof parsed;
    } catch {
      return { ok: false, code: 'failed', message: 'Unable to parse translation response.' };
    }

    const data = parsed.data;
    if (!data?.translatedText || !data.translationId || !data.requestId || !data.originalText) {
      return { ok: false, code: 'failed', message: 'Unable to complete translation.' };
    }

    return {
      ok: true,
      requestId: data.requestId,
      translationId: data.translationId,
      originalText: data.originalText,
      translatedText: data.translatedText,
      sourceLanguage: data.sourceLanguage ?? null,
      targetLanguage: data.targetLanguage ?? input.targetLanguage,
      ambiguityNote: data.ambiguityNote ?? null,
      status: data.status ?? 'completed',
    };
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    mainLogger.warn('Language barrier translate failed', {
      reason: aborted ? 'timeout' : error instanceof Error ? error.name : 'unknown',
      requestId: input.requestId,
    });
    return {
      ok: false,
      code: aborted ? 'timeout' : 'provider_unavailable',
      message: aborted
        ? 'Translation timed out. Try again.'
        : 'Unable to reach the API. Check that the server is running.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function suggestReplyViaApi(
  config: DesktopConfig,
  input: LanguageBarrierSuggestReplyRequest,
): Promise<LanguageBarrierSuggestReplyResult> {
  const url = `${config.apiOrigin}/api/v1/me/language-barrier/suggest-reply`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const authSession = getDesktopAuthSession();

  try {
    const response = await authSession.fetch(url, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        origin: config.authRequestOrigin,
      },
      body: JSON.stringify({
        requestId: input.requestId,
        originalUtterance: input.originalUtterance,
        translatedUtterance: input.translatedUtterance ?? null,
        userInstruction: input.userInstruction,
        replyLanguage: input.replyLanguage,
        explanationLanguage: input.explanationLanguage ?? null,
        conversationSessionId: input.conversationSessionId,
        sourceSegmentId: input.sourceSegmentId,
      }),
      signal: controller.signal,
      credentials: 'include',
    });

    const bodyText = await response.text();
    if (!response.ok) {
      mainLogger.warn('Language barrier suggest-reply failed', {
        status: response.status,
        requestId: input.requestId,
      });
      return {
        ok: false,
        code: toErrorCode(response.status),
        message: failureMessage(response.status, bodyText),
      };
    }

    let parsed: {
      data?: {
        requestId?: string;
        suggestionId?: string;
        replyText?: string;
        explanationText?: string | null;
        replyLanguage?: string;
      };
    };
    try {
      parsed = JSON.parse(bodyText) as typeof parsed;
    } catch {
      return { ok: false, code: 'failed', message: 'Unable to parse suggested reply response.' };
    }

    const data = parsed.data;
    if (!data?.replyText || !data.suggestionId || !data.requestId) {
      return { ok: false, code: 'failed', message: 'Unable to generate a suggested reply.' };
    }

    return {
      ok: true,
      requestId: data.requestId,
      suggestionId: data.suggestionId,
      replyText: data.replyText,
      explanationText: data.explanationText ?? null,
      replyLanguage: data.replyLanguage ?? input.replyLanguage,
    };
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    mainLogger.warn('Language barrier suggest-reply failed', {
      reason: aborted ? 'timeout' : error instanceof Error ? error.name : 'unknown',
      requestId: input.requestId,
    });
    return {
      ok: false,
      code: aborted ? 'timeout' : 'provider_unavailable',
      message: aborted
        ? 'Suggested reply timed out. Try again.'
        : 'Unable to reach the API. Check that the server is running.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
