import { DatabaseError } from '@project/db';

import { ApiError } from '../errors/api-error.js';

/**
 * Walk Error.cause chains for an ApiError thrown inside a DB transaction wrapper.
 */
export function extractApiError(error: unknown): ApiError | null {
  let current: unknown = error;
  const seen = new Set<unknown>();
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    if (current instanceof ApiError) {
      return current;
    }
    current = 'cause' in current ? (current as { cause?: unknown }).cause : undefined;
  }
  return null;
}

/**
 * Translate repository/database errors into the standardized API error contract.
 * Never expose PostgreSQL details.
 */
export function mapDatabaseErrorToApi(error: unknown): ApiError {
  const nestedApi = extractApiError(error);
  if (nestedApi) {
    return nestedApi;
  }

  if (error instanceof DatabaseError) {
    switch (error.code) {
      case 'NOT_FOUND':
        return new ApiError('NOT_FOUND', error.message);
      case 'CONSTRAINT_VIOLATION':
        return new ApiError(
          'CONFLICT',
          'The request conflicts with the current state of the resource.',
        );
      case 'CONNECTION_FAILURE':
        return new ApiError('DEPENDENCY_UNAVAILABLE', 'A required dependency is unavailable.');
      case 'TRANSACTION_FAILURE':
        return new ApiError('INTERNAL_ERROR');
      default:
        return new ApiError('INTERNAL_ERROR');
    }
  }

  return new ApiError('INTERNAL_ERROR');
}
