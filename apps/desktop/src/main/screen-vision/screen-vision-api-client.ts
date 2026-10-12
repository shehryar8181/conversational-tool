import type { DesktopConfig } from '../config/desktop-config.js';
import { getDesktopAuthSession } from '../auth/auth-session.js';
import { mainLogger } from '../lib/logger.js';
import type {
  ScreenVisionErrorCode,
  ScreenVisionUnderstandResult,
} from '../../shared/types/screen-vision-types.js';

const REQUEST_TIMEOUT_MS = 90_000;
const MAX_PNG_BYTES = 8 * 1024 * 1024;

export interface ScreenVisionApiUnderstandInput {
  readonly requestId: string;
  readonly captureId: string;
  readonly mimeType: 'image/png';
  readonly width: number;
  readonly height: number;
  readonly pngBytes: Uint8Array;
  readonly instruction?: string;
  readonly purpose?: 'understand' | 'coding' | 'debugging';
  readonly conversationMode?: string;
  readonly responseStyle?: string;
  readonly outputLanguage?: string;
}

function toErrorCode(status: number, networkError?: boolean): ScreenVisionErrorCode {
  if (networkError) {
    return 'provider_unavailable';
  }
  if (status === 401) {
    return 'unauthorized';
  }
  if (status === 413) {
    return 'image_too_large';
  }
  if (status === 403) {
    return 'unauthorized';
  }
  if (status === 429) {
    return 'quota_exceeded';
  }
  if (status === 400) {
    return 'unsupported';
  }
  if (status === 408 || status === 504) {
    return 'timeout';
  }
  return 'failed';
}

function failureMessage(status: number, bodyText: string, networkError?: boolean): string {
  if (networkError) {
    return 'Unable to reach the API. Check that the server is running.';
  }
  if (status === 401) {
    return 'Sign in again to analyze a screenshot.';
  }
  try {
    const parsed = JSON.parse(bodyText) as { error?: { code?: string; message?: string } };
    if (parsed.error?.code === 'FEATURE_DISABLED') {
      return 'Screen analysis is not currently available.';
    }
    if (parsed.error?.code === 'ENTITLEMENT_DENIED') {
      return 'Your account is not entitled to use screen analysis.';
    }
    if (parsed.error?.code === 'QUOTA_EXCEEDED') {
      return 'Your account has reached its usage allowance for this period.';
    }
    if (parsed.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // ignore
  }
  if (status === 403) {
    return 'Your account is not entitled to use screen analysis.';
  }
  if (status === 429) {
    return 'Your account has reached its usage allowance, or the AI provider rate-limited the request. Try again later.';
  }
  if (status === 400) {
    return 'The configured AI model could not analyze this image. Set OPENAI_VISION_MODEL to a vision-capable model.';
  }
  if (status === 413) {
    return 'Screenshot is too large to analyze. Capture again at a smaller resolution.';
  }
  return 'Unable to analyze the screenshot.';
}

/**
 * Authenticated HTTP client for M27 Vision Understanding and M28 Screen Coding.
 * Credentials stay in the main process via the desktop auth session.
 */
export async function understandScreenViaApi(
  config: DesktopConfig,
  input: ScreenVisionApiUnderstandInput,
): Promise<ScreenVisionUnderstandResult> {
  if (input.pngBytes.byteLength < 8 || input.pngBytes.byteLength > MAX_PNG_BYTES) {
    return {
      ok: false,
      code: 'image_too_large',
      message: 'Screenshot is missing or exceeds the supported size limit.',
    };
  }

  const purpose = input.purpose ?? 'understand';
  const imageBase64 = Buffer.from(input.pngBytes).toString('base64');
  const url = `${config.apiOrigin}/api/v1/me/screen-vision/understand`;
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
        captureId: input.captureId,
        mimeType: input.mimeType,
        width: input.width,
        height: input.height,
        imageBase64,
        instruction: input.instruction,
        purpose,
        conversationMode: input.conversationMode,
        responseStyle: input.responseStyle,
        outputLanguage: input.outputLanguage,
      }),
      signal: controller.signal,
      credentials: 'include',
    });

    const bodyText = await response.text();
    if (!response.ok) {
      mainLogger.warn('Screen vision request failed', {
        status: response.status,
        captureId: input.captureId,
        purpose,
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
        captureId?: string;
        answerId?: string;
        answerText?: string;
        responseLanguage?: string;
        requiresPersonalization?: boolean;
      };
    };
    try {
      parsed = JSON.parse(bodyText) as typeof parsed;
    } catch {
      return {
        ok: false,
        code: 'failed',
        message: 'Unable to analyze the screenshot.',
      };
    }

    const data = parsed.data;
    if (!data?.answerText || !data.answerId || !data.captureId || !data.requestId) {
      return {
        ok: false,
        code: 'failed',
        message: 'Unable to analyze the screenshot.',
      };
    }

    mainLogger.info('Screen vision analysis completed', {
      captureId: data.captureId,
      purpose,
      answerChars: data.answerText.length,
    });

    return {
      ok: true,
      requestId: data.requestId,
      captureId: data.captureId,
      answerId: data.answerId,
      answerText: data.answerText,
      responseLanguage: data.responseLanguage,
      requiresPersonalization: Boolean(data.requiresPersonalization),
    };
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    mainLogger.warn('Screen vision request failed', {
      reason: aborted ? 'timeout' : error instanceof Error ? error.name : 'unknown',
      captureId: input.captureId,
    });
    return {
      ok: false,
      code: aborted ? 'timeout' : 'provider_unavailable',
      message: aborted
        ? 'Vision analysis timed out. Try again.'
        : 'Unable to reach the API. Check that the server is running.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
