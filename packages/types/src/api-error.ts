/**
 * Framework-independent API error codes.
 * Some codes are reserved for later milestones (auth, rate limiting).
 */
export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'ENTITLEMENT_DENIED'
  | 'FEATURE_DISABLED'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMITED'
  | 'DEPENDENCY_UNAVAILABLE'
  | 'PAYLOAD_TOO_LARGE'
  | 'BAD_REQUEST'
  | 'INTERNAL_ERROR';

export interface ApiErrorBody {
  code: ApiErrorCode;
  message: string;
  requestId?: string;
  details?: ReadonlyArray<{
    path: string;
    message: string;
  }>;
}

export interface ApiErrorResponse {
  error: ApiErrorBody;
}
