import { DatabaseError } from '@project/db';

import { ApiError } from '../errors/api-error.js';

/**
 * Translate repository/database errors into the standardized API error contract.
 * Never expose PostgreSQL details.
 */
export function mapDatabaseErrorToApi(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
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
