export type QueueErrorCode =
  | 'INVALID_PAYLOAD'
  | 'UNKNOWN_JOB_TYPE'
  | 'TRANSIENT_PROCESSING'
  | 'PERMANENT_PROCESSING'
  | 'CONFIGURATION'
  | 'INFRASTRUCTURE'
  | 'TIMEOUT';

export class QueueError extends Error {
  readonly code: QueueErrorCode;
  readonly retryable: boolean;
  readonly cause?: unknown;

  constructor(
    code: QueueErrorCode,
    message: string,
    options?: { retryable?: boolean; cause?: unknown },
  ) {
    super(message);
    this.name = 'QueueError';
    this.code = code;
    this.retryable =
      options?.retryable ?? (code === 'TRANSIENT_PROCESSING' || code === 'INFRASTRUCTURE');
    this.cause = options?.cause;
  }
}

export function isQueueError(error: unknown): error is QueueError {
  return error instanceof QueueError;
}
