import type { ApiErrorCode, ApiErrorResponse } from '@project/types';

import { API_ERROR_STATUS, SAFE_ERROR_MESSAGES } from './error-codes.js';

export interface ApiErrorDetail {
  path: string;
  message: string;
}

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly statusCode: number;
  readonly details?: ApiErrorDetail[];
  readonly expose: boolean;

  constructor(
    code: ApiErrorCode,
    message?: string,
    options?: {
      details?: ApiErrorDetail[];
      statusCode?: number;
      cause?: unknown;
      /** When false, clients always receive the safe default message. */
      expose?: boolean;
    },
  ) {
    const safeMessage = message ?? SAFE_ERROR_MESSAGES[code];
    super(safeMessage, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'ApiError';
    this.code = code;
    this.statusCode = options?.statusCode ?? API_ERROR_STATUS[code];
    this.details = options?.details;
    this.expose = options?.expose ?? true;
  }

  toResponse(requestId?: string): ApiErrorResponse {
    return {
      error: {
        code: this.code,
        message: this.expose ? this.message : SAFE_ERROR_MESSAGES[this.code],
        ...(requestId ? { requestId } : {}),
        ...(this.details && this.details.length > 0 ? { details: this.details } : {}),
      },
    };
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
