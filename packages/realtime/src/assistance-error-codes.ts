export const ASSISTANCE_ERROR_CODES = [
  'ASSISTANCE_UNAUTHORIZED',
  'ASSISTANCE_FORBIDDEN',
  'ASSISTANCE_NOT_CONFIGURED',
  'ASSISTANCE_PROVIDER_REJECTED',
  'ASSISTANCE_PROVIDER_UNAVAILABLE',
  'ASSISTANCE_PROVIDER_TIMEOUT',
  'ASSISTANCE_RATE_LIMITED',
  'ASSISTANCE_QUOTA_EXCEEDED',
  'ASSISTANCE_CONCURRENCY_LIMIT',
  'ASSISTANCE_INVALID_SETTINGS',
  'ASSISTANCE_INSUFFICIENT_CONTEXT',
  'ASSISTANCE_QUESTION_TOO_LONG',
  'ASSISTANCE_INVALID_MODEL_OUTPUT',
  'ASSISTANCE_STREAM_NOT_FOUND',
  'ASSISTANCE_STALE_REQUEST',
  'ASSISTANCE_CANCELLED',
  'ASSISTANCE_INTERNAL_ERROR',
] as const;

export type AssistanceErrorCode = (typeof ASSISTANCE_ERROR_CODES)[number];

export const RECOVERABLE_ASSISTANCE_ERROR_CODES: ReadonlySet<AssistanceErrorCode> = new Set([
  'ASSISTANCE_PROVIDER_UNAVAILABLE',
  'ASSISTANCE_PROVIDER_TIMEOUT',
  'ASSISTANCE_RATE_LIMITED',
  'ASSISTANCE_CONCURRENCY_LIMIT',
  'ASSISTANCE_QUESTION_TOO_LONG',
]);

export function isRecoverableAssistanceError(code: AssistanceErrorCode): boolean {
  return RECOVERABLE_ASSISTANCE_ERROR_CODES.has(code);
}

export function safeAssistanceErrorMessage(code: AssistanceErrorCode): string {
  switch (code) {
    case 'ASSISTANCE_UNAUTHORIZED':
      return 'Authentication is required for assistance.';
    case 'ASSISTANCE_FORBIDDEN':
      return 'Your account is not entitled to use assistance.';
    case 'ASSISTANCE_NOT_CONFIGURED':
      return 'Conversation assistance is not configured on the server.';
    case 'ASSISTANCE_PROVIDER_REJECTED':
      return 'The assistance model rejected the request configuration.';
    case 'ASSISTANCE_PROVIDER_UNAVAILABLE':
      return 'The assistance service is temporarily unavailable.';
    case 'ASSISTANCE_PROVIDER_TIMEOUT':
      return 'The assistance request timed out.';
    case 'ASSISTANCE_RATE_LIMITED':
      return 'Too many assistance requests. Please wait a moment.';
    case 'ASSISTANCE_QUOTA_EXCEEDED':
      return 'Your account has reached its assistance usage allowance for this period.';
    case 'ASSISTANCE_CONCURRENCY_LIMIT':
      return 'An assistance request is already in progress.';
    case 'ASSISTANCE_INVALID_SETTINGS':
      return 'Assistance settings are invalid.';
    case 'ASSISTANCE_INSUFFICIENT_CONTEXT':
      return 'Not enough finalized conversation context for a suggestion.';
    case 'ASSISTANCE_QUESTION_TOO_LONG':
      return 'This question exceeds the supported length. Ask a shorter question or split it into parts.';
    case 'ASSISTANCE_INVALID_MODEL_OUTPUT':
      return 'The assistance model returned an unusable response.';
    case 'ASSISTANCE_STREAM_NOT_FOUND':
      return 'Start listening and let the app capture a question before requesting an answer.';
    case 'ASSISTANCE_STALE_REQUEST':
      return 'The assistance request is no longer valid.';
    case 'ASSISTANCE_CANCELLED':
      return 'The assistance request was cancelled.';
    case 'ASSISTANCE_INTERNAL_ERROR':
      return 'An assistance error occurred.';
    default: {
      const _exhaustive: never = code;
      return _exhaustive;
    }
  }
}
