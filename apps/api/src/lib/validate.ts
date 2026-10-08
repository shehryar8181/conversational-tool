import type { ZodType } from 'zod';

import { ApiError, type ApiErrorDetail } from '../errors/api-error.js';

/**
 * Parse untrusted HTTP input with Zod before it reaches application services.
 */
export function parseRequest<T>(schema: ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (result.success) {
    return result.data;
  }

  const details: ApiErrorDetail[] = result.error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join('.') : '(root)',
    message: issue.message,
  }));

  throw new ApiError('VALIDATION_ERROR', 'The request is invalid.', { details });
}
