export type NotificationErrorCode =
  | 'UNKNOWN_TYPE'
  | 'INVALID_VARIABLES'
  | 'INVALID_LINK'
  | 'HEADER_INJECTION'
  | 'TRANSPORT_UNAVAILABLE'
  | 'PROVIDER_REJECTED'
  | 'PROVIDER_TRANSIENT'
  | 'IDEMPOTENCY_CONFLICT'
  | 'DELIVERY_NOT_FOUND'
  | 'INVALID_STATE'
  | 'CONFIGURATION';

export class NotificationError extends Error {
  readonly code: NotificationErrorCode;
  readonly retryable: boolean;

  constructor(
    code: NotificationErrorCode,
    message: string,
    options?: { readonly retryable?: boolean; readonly cause?: unknown },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'NotificationError';
    this.code = code;
    this.retryable = options?.retryable ?? false;
  }
}

export function isNotificationError(error: unknown): error is NotificationError {
  return error instanceof NotificationError;
}
