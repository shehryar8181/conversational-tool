import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { AuthError } from '@project/auth';
import { apiErrorResponseSchema } from '@project/validation';

import { ApiError, isApiError } from '../errors/api-error.js';
import { SAFE_ERROR_MESSAGES } from '../errors/error-codes.js';

const SENSITIVE_PATTERN =
  /FAKE_DATABASE_PASSWORD|FAKE_REDIS_PASSWORD|FAKE_API_SECRET|FAKE_AUTH_SECRET|FAKE_PASSWORD|FAKE_SESSION_TOKEN|FAKE_RESET_TOKEN|DATABASE_URL|REDIS_URL|password|secret|token|api[_-]?key/i;

function sanitizeLogMessage(message: string): string {
  return SENSITIVE_PATTERN.test(message) ? 'An unexpected error occurred.' : message;
}

function mapFastifyError(error: FastifyError): ApiError {
  if (error.statusCode === 413 || error.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
    return new ApiError('PAYLOAD_TOO_LARGE');
  }

  if (
    error.statusCode === 400 &&
    (error.code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE' ||
      error.code === 'FST_ERR_CTP_EMPTY_JSON_BODY' ||
      error.code === 'FST_ERR_CTP_INVALID_JSON_BODY' ||
      /json/i.test(error.message))
  ) {
    return new ApiError('BAD_REQUEST', 'The request body is malformed.');
  }

  if (error.validation) {
    return new ApiError('VALIDATION_ERROR', 'The request is invalid.', {
      details: error.validation.map((issue) => ({
        path: issue.instancePath || issue.schemaPath || '(root)',
        message: issue.message ?? 'Invalid value',
      })),
    });
  }

  if (error.statusCode === 404) {
    return new ApiError('NOT_FOUND');
  }

  if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
    return new ApiError('BAD_REQUEST', SAFE_ERROR_MESSAGES.BAD_REQUEST, {
      statusCode: error.statusCode,
    });
  }

  return new ApiError('INTERNAL_ERROR');
}

function sendApiError(reply: FastifyReply, request: FastifyRequest, error: ApiError): void {
  const payload = apiErrorResponseSchema.parse(error.toResponse(request.id));
  void reply.status(error.statusCode).send(payload);
}

function mapAuthError(error: AuthError): ApiError {
  switch (error.code) {
    case 'UNAUTHENTICATED':
      return new ApiError('UNAUTHENTICATED', error.message);
    case 'FORBIDDEN':
    case 'ACCOUNT_DISABLED':
    case 'ACCOUNT_DELETED':
      return new ApiError('FORBIDDEN', error.message);
    case 'NOT_FOUND':
      return new ApiError('NOT_FOUND', error.message);
    case 'EMAIL_UNAVAILABLE':
      return new ApiError('DEPENDENCY_UNAVAILABLE', error.message);
    case 'RATE_LIMITED':
      return new ApiError('RATE_LIMITED', error.message);
    case 'BAD_REQUEST':
      return new ApiError('BAD_REQUEST', error.message);
    default:
      return new ApiError('INTERNAL_ERROR');
  }
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) => {
    sendApiError(reply, request, new ApiError('NOT_FOUND'));
  });

  app.setErrorHandler((error, request, reply) => {
    let apiError: ApiError;
    if (isApiError(error)) {
      apiError = error;
    } else if (error instanceof AuthError) {
      apiError = mapAuthError(error);
    } else {
      apiError = mapFastifyError(error as FastifyError);
    }

    if (apiError.statusCode >= 500) {
      const rawMessage = error instanceof Error ? error.message : 'Unknown error';
      request.log.error(
        {
          err: {
            message: sanitizeLogMessage(rawMessage),
            code: apiError.code,
          },
          requestId: request.id,
        },
        'request-error',
      );
      try {
        app.appContext.errorReporter.captureException({
          error,
          category: 'internal',
          severity: 'unexpected',
          component: 'http',
          tags: { code: apiError.code },
        });
        app.appContext.metrics.incrementCounter('http.errors', {
          outcome: '5xx',
          code: apiError.code,
        });
      } catch {
        // Observability must not mask the original failure.
      }
    } else if (apiError.statusCode >= 400) {
      request.log.warn(
        {
          code: apiError.code,
          requestId: request.id,
        },
        'client-error',
      );
      try {
        app.appContext.metrics.incrementCounter('http.errors', {
          outcome: '4xx',
          code: apiError.code,
        });
      } catch {
        // ignore
      }
    }

    // Never expose stack traces or raw messages for unexpected failures in production.
    if (app.appContext.config.environment === 'production' && apiError.code === 'INTERNAL_ERROR') {
      sendApiError(reply, request, new ApiError('INTERNAL_ERROR'));
      return;
    }

    sendApiError(reply, request, apiError);
  });
}
