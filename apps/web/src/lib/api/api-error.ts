import type { ApiErrorBody, ApiErrorCode, ApiErrorResponse } from '@project/types';

export class ApiClientError extends Error {
  readonly code: ApiErrorCode | 'NETWORK_ERROR' | 'INVALID_RESPONSE';
  readonly statusCode: number;
  readonly requestId?: string;
  readonly details?: ApiErrorBody['details'];

  constructor(
    code: ApiErrorCode | 'NETWORK_ERROR' | 'INVALID_RESPONSE',
    message: string,
    options?: {
      statusCode?: number;
      requestId?: string;
      details?: ApiErrorBody['details'];
      cause?: unknown;
    },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'ApiClientError';
    this.code = code;
    this.statusCode = options?.statusCode ?? 0;
    this.requestId = options?.requestId;
    this.details = options?.details;
  }
}

export function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const error = (value as { error?: unknown }).error;
  if (!error || typeof error !== 'object') {
    return false;
  }
  const body = error as { code?: unknown; message?: unknown };
  return typeof body.code === 'string' && typeof body.message === 'string';
}

export function parseApiErrorPayload(payload: unknown, statusCode: number): ApiClientError {
  if (isApiErrorResponse(payload)) {
    return new ApiClientError(payload.error.code, payload.error.message, {
      statusCode,
      requestId: payload.error.requestId,
      details: payload.error.details,
    });
  }

  return new ApiClientError('INVALID_RESPONSE', 'The API returned an unexpected error response.', {
    statusCode,
  });
}

export function toUserFacingApiMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    switch (error.code) {
      case 'NETWORK_ERROR':
        return 'The API could not be reached. Check that the backend is running.';
      case 'UNAUTHENTICATED':
        return 'Your session has expired. Please sign in again.';
      case 'FORBIDDEN':
        return 'You do not have permission to perform this action.';
      case 'ENTITLEMENT_DENIED':
        return 'Your account is not entitled to use this capability.';
      case 'FEATURE_DISABLED':
        return 'This feature is not currently available.';
      case 'NOT_FOUND':
        return 'The requested resource was not found.';
      case 'CONFLICT':
        return error.message || 'This action conflicts with the current state.';
      case 'QUOTA_EXCEEDED':
        return 'Your account has reached its usage allowance for this period.';
      case 'RATE_LIMITED':
        return 'Too many requests. Please try again later.';
      case 'DEPENDENCY_UNAVAILABLE':
        return 'A required service is temporarily unavailable.';
      case 'VALIDATION_ERROR':
        return error.message || 'Please check the form fields and try again.';
      default:
        return error.message || 'Something went wrong. Please try again.';
    }
  }

  if (error instanceof Error && error.message) {
    return 'Something went wrong. Please try again.';
  }

  return 'Something went wrong. Please try again.';
}
