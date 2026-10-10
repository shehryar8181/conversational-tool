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

/** Sanitized provider diagnostics safe for server logs (never prompts/keys/content). */
export interface AiProviderErrorDiagnostics {
  readonly status?: number;
  readonly code?: string;
  readonly type?: string;
  readonly param?: string;
}

export type AiProviderError = Error & {
  readonly name: 'AiProviderError';
  readonly category: AiProviderFailureCategory;
  readonly retryable: boolean;
  readonly diagnostics?: AiProviderErrorDiagnostics;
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
  options?: {
    retryable?: boolean;
    cause?: unknown;
    diagnostics?: AiProviderErrorDiagnostics;
  },
): AiProviderError {
  const error = new Error(SAFE_MESSAGES[category]) as AiProviderError;
  error.name = 'AiProviderError';
  Object.defineProperty(error, 'category', { value: category, enumerable: true });
  Object.defineProperty(error, 'retryable', {
    value: options?.retryable ?? isRetryableCategory(category),
    enumerable: true,
  });
  if (options?.diagnostics) {
    Object.defineProperty(error, 'diagnostics', {
      value: options.diagnostics,
      enumerable: true,
    });
  }
  if (options?.cause !== undefined) {
    Object.defineProperty(error, 'cause', { value: options.cause, enumerable: false });
  }
  return error;
}

export function extractSafeProviderDiagnostics(error: unknown): AiProviderErrorDiagnostics {
  if (!error || typeof error !== 'object') {
    return {};
  }
  const status =
    'status' in error && typeof (error as { status?: unknown }).status === 'number'
      ? (error as { status: number }).status
      : undefined;
  const code =
    'code' in error && typeof (error as { code?: unknown }).code === 'string'
      ? String((error as { code: string }).code).slice(0, 64)
      : undefined;
  const nested =
    'error' in error && typeof (error as { error?: unknown }).error === 'object'
      ? ((error as { error: Record<string, unknown> }).error ?? {})
      : {};
  const typeRaw =
    ('type' in error && typeof (error as { type?: unknown }).type === 'string'
      ? String((error as { type: string }).type)
      : undefined) ?? (typeof nested.type === 'string' ? String(nested.type) : undefined);
  const paramRaw =
    ('param' in error && typeof (error as { param?: unknown }).param === 'string'
      ? String((error as { param: string }).param)
      : undefined) ?? (typeof nested.param === 'string' ? String(nested.param) : undefined);
  return {
    status,
    code,
    type: typeRaw?.slice(0, 64),
    param: paramRaw?.slice(0, 128),
  };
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

  const diagnostics = extractSafeProviderDiagnostics(error);

  if (error && typeof error === 'object') {
    const status = diagnostics.status;
    const code = (diagnostics.code ?? '').toLowerCase();
    const message =
      'message' in error && typeof (error as { message?: unknown }).message === 'string'
        ? String((error as { message: string }).message)
        : '';
    const name =
      'name' in error && typeof (error as { name?: unknown }).name === 'string'
        ? String((error as { name: string }).name)
        : '';

    if (name === 'AbortError' || code === 'abort_err' || /aborted/i.test(message)) {
      return createAiProviderError('cancelled', { cause: error, diagnostics });
    }
    if (
      code === 'etimedout' ||
      code === 'err_canceled' ||
      name === 'APIConnectionTimeoutError' ||
      status === 408 ||
      /timeout/i.test(message)
    ) {
      return createAiProviderError('timeout', { cause: error, diagnostics });
    }
    if (
      name === 'APIConnectionError' ||
      code === 'econnreset' ||
      code === 'enotfound' ||
      code === 'econnrefused' ||
      /network|fetch failed|socket/i.test(message)
    ) {
      return createAiProviderError('network_error', { cause: error, diagnostics });
    }
    if (
      status === 401 ||
      status === 403 ||
      /invalid.?api.?key|authentication|unauthorized/i.test(message)
    ) {
      return createAiProviderError('authentication_failed', { cause: error, diagnostics });
    }
    if (status === 429 || /rate.?limit/i.test(message)) {
      return createAiProviderError('rate_limited', { cause: error, diagnostics });
    }
    if (/quota|insufficient_quota|billing/i.test(message) || code.includes('quota')) {
      return createAiProviderError('quota_exceeded', { cause: error, diagnostics });
    }
    if (status === 404 || /model.?not.?found|unsupported.?model|does not exist/i.test(message)) {
      return createAiProviderError('unsupported_model', { cause: error, diagnostics });
    }
    if (
      status === 400 ||
      code === 'invalid_json_schema' ||
      /unsupported.?schema|invalid.?schema|invalid_request|invalid.?json.?schema/i.test(message)
    ) {
      return createAiProviderError('invalid_request', { cause: error, diagnostics });
    }
    if (status !== undefined && status >= 500) {
      return createAiProviderError('provider_unavailable', { cause: error, diagnostics });
    }
  }

  return createAiProviderError('unknown_provider_error', { cause: error, diagnostics });
}
