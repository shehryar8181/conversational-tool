import type { ApiErrorCode } from '@project/types';

/**
 * HTTP status mapping for API error codes.
 * UNAUTHENTICATED, FORBIDDEN, RATE_LIMITED, CONFLICT are reserved for later milestones.
 */
export const API_ERROR_STATUS: Record<ApiErrorCode, number> = {
  VALIDATION_ERROR: 400,
  BAD_REQUEST: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  ENTITLEMENT_DENIED: 403,
  FEATURE_DISABLED: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  QUOTA_EXCEEDED: 429,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  DEPENDENCY_UNAVAILABLE: 503,
};

export const SAFE_ERROR_MESSAGES: Record<ApiErrorCode, string> = {
  VALIDATION_ERROR: 'The request is invalid.',
  BAD_REQUEST: 'The request could not be understood.',
  UNAUTHENTICATED: 'Authentication is required.',
  FORBIDDEN: 'You do not have permission to perform this action.',
  ENTITLEMENT_DENIED: 'Your account is not entitled to use this capability.',
  FEATURE_DISABLED: 'This feature is not currently available.',
  NOT_FOUND: 'The requested resource was not found.',
  CONFLICT: 'The request conflicts with the current state of the resource.',
  PAYLOAD_TOO_LARGE: 'The request payload is too large.',
  QUOTA_EXCEEDED: 'Your account has reached its usage allowance for this period.',
  RATE_LIMITED: 'Too many requests. Please try again later.',
  INTERNAL_ERROR: 'An unexpected error occurred.',
  DEPENDENCY_UNAVAILABLE: 'A required dependency is unavailable.',
};
