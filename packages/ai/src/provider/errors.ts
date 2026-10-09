/**
 * Provider-neutral error model for text-generation adapters (M16).
 * Feature layers map these categories to their own safe client error codes.
 */

export type AiProviderFailureCategory =
  | 'missing_configuration'
  | 'authentication_failed'
  | 'unsupported_model'
  | 'invalid_request'
  | 'invalid_response'
  | 'rate_limited'
  | 'quota_exceeded'
  | 'timeout'
  | 'network_error'
  | 'provider_unavailable'
  | 'cancelled'
  | 'unknown_provider_error';

const SAFE_MESSAGES: Record<AiProviderFailureCategory, string> = {
  missing_configuration: 'AI provider is not configured.',
  authentication_failed: 'AI provider credentials were rejected.',
  unsupported_model: 'The configured AI model is not supported.',
  invalid_request: 'The AI request was rejected as invalid.',
  invalid_response: 'The AI provider returned an invalid response.',
  rate_limited: 'AI provider rate limit reached. Try again shortly.',
  quota_exceeded: 'AI provider quota exceeded.',
  timeout: 'AI provider request timed out.',
  network_error: 'AI provider network error.',
  provider_unavailable: 'AI provider is temporarily unavailable.',
  cancelled: 'AI request was cancelled.',
  unknown_provider_error: 'AI provider request failed.',
};

export type AiProviderError = Error & {
  readonly name: 'AiProviderError';
  readonly category: AiProviderFailureCategory;
  readonly retryable: boolean;
};

export function isAiProviderError(error: unknown): error is AiProviderError {
  return Boolean(
    error &&
    typeof error === 'object' &&
    (error as { name?: unknown }).name === 'AiProviderError' &&
    typeof (error as { category?: unknown }).category === 'string',
  );
}

export function createAiProviderError(
  category: AiProviderFailureCategory,
  options?: { retryable?: boolean; cause?: unknown },
): AiProviderError {
  const error = new Error(SAFE_MESSAGES[category]) as AiProviderError;
  error.name = 'AiProviderError';
  Object.defineProperty(error, 'category', { value: category, enumerable: true });
  Object.defineProperty(error, 'retryable', {
    value: options?.retryable ?? isRetryableCategory(category),
    enumerable: true,
  });
  if (options?.cause !== undefined) {
    Object.defineProperty(error, 'cause', { value: options.cause, enumerable: false });
  }
  return error;
}

export function isRetryableCategory(category: AiProviderFailureCategory): boolean {
  return (
    category === 'rate_limited' ||
    category === 'timeout' ||
    category === 'network_error' ||
    category === 'provider_unavailable'
  );
}

/**
 * Map unknown SDK / HTTP failures into safe provider categories.
 * Never returns raw provider bodies or credentials.
 */
export function normalizeProviderFailure(error: unknown): AiProviderError {
  if (isAiProviderError(error)) {
    return error;
  }

  if (error && typeof error === 'object') {
    const status =
      'status' in error && typeof (error as { status?: unknown }).status === 'number'
        ? (error as { status: number }).status
        : undefined;
    const code =
      'code' in error && typeof (error as { code?: unknown }).code === 'string'
        ? String((error as { code: string }).code).toLowerCase()
        : '';
    const message =
      'message' in error && typeof (error as { message?: unknown }).message === 'string'
        ? String((error as { message: string }).message)
        : '';
    const name =
      'name' in error && typeof (error as { name?: unknown }).name === 'string'
        ? String((error as { name: string }).name)
        : '';

    if (name === 'AbortError' || code === 'abort_err' || /aborted/i.test(message)) {
      return createAiProviderError('cancelled', { cause: error });
    }
    if (
      code === 'etimedout' ||
      code === 'err_canceled' ||
      name === 'APIConnectionTimeoutError' ||
      status === 408 ||
      /timeout/i.test(message)
    ) {
      return createAiProviderError('timeout', { cause: error });
    }
    if (
      name === 'APIConnectionError' ||
      code === 'econnreset' ||
      code === 'enotfound' ||
      code === 'econnrefused' ||
      /network|fetch failed|socket/i.test(message)
    ) {
      return createAiProviderError('network_error', { cause: error });
    }
    if (
      status === 401 ||
      status === 403 ||
      /invalid.?api.?key|authentication|unauthorized/i.test(message)
    ) {
      return createAiProviderError('authentication_failed', { cause: error });
    }
    if (status === 429 || /rate.?limit/i.test(message)) {
      return createAiProviderError('rate_limited', { cause: error });
    }
    if (/quota|insufficient_quota|billing/i.test(message) || code.includes('quota')) {
      return createAiProviderError('quota_exceeded', { cause: error });
    }
    if (status === 404 || /model.?not.?found|unsupported.?model|does not exist/i.test(message)) {
      return createAiProviderError('unsupported_model', { cause: error });
    }
    if (status === 400 || /unsupported.?schema|invalid.?schema|invalid_request/i.test(message)) {
      return createAiProviderError('invalid_request', { cause: error });
    }
    if (status !== undefined && status >= 500) {
      return createAiProviderError('provider_unavailable', { cause: error });
    }
  }

  return createAiProviderError('unknown_provider_error', { cause: error });
}
