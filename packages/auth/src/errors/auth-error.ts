export type AuthErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'ACCOUNT_DISABLED'
  | 'ACCOUNT_DELETED'
  | 'NOT_FOUND'
  | 'EMAIL_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'BAD_REQUEST'
  | 'INTERNAL_ERROR';

export class AuthError extends Error {
  readonly code: AuthErrorCode;
  readonly statusCode: number;

  constructor(code: AuthErrorCode, message: string, statusCode?: number) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    this.statusCode =
      statusCode ??
      ({
        UNAUTHENTICATED: 401,
        FORBIDDEN: 403,
        ACCOUNT_DISABLED: 403,
        ACCOUNT_DELETED: 403,
        NOT_FOUND: 404,
        EMAIL_UNAVAILABLE: 503,
        RATE_LIMITED: 429,
        BAD_REQUEST: 400,
        INTERNAL_ERROR: 500,
      }[code] as number);
  }
}
