export type RedisErrorCode = 'CONNECTION_FAILURE' | 'TIMEOUT' | 'CONFIGURATION' | 'UNKNOWN';

export class RedisError extends Error {
  readonly code: RedisErrorCode;
  readonly cause?: unknown;

  constructor(code: RedisErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'RedisError';
    this.code = code;
    this.cause = cause;
  }
}

export function mapRedisError(error: unknown): RedisError {
  if (error instanceof RedisError) {
    return error;
  }

  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    if (message.includes('timeout')) {
      return new RedisError('TIMEOUT', 'Redis operation timed out.', error);
    }
    if (
      message.includes('connect') ||
      message.includes('econnrefused') ||
      message.includes('enotfound') ||
      message.includes('connection is closed')
    ) {
      return new RedisError('CONNECTION_FAILURE', 'Redis connection failed.', error);
    }
  }

  return new RedisError('UNKNOWN', 'An unexpected Redis error occurred.', error);
}
