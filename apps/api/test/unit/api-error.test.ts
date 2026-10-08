import { describe, expect, it } from 'vitest';

import { ApiError } from '../../src/errors/api-error.js';
import { API_ERROR_STATUS } from '../../src/errors/error-codes.js';
import { sanitizeIncomingRequestId } from '../../src/lib/request-id.js';
import { parseRequest } from '../../src/lib/validate.js';
import { systemPingBodySchema } from '../../src/schemas/common-schemas.js';

describe('ApiError', () => {
  it('maps codes to HTTP statuses', () => {
    expect(API_ERROR_STATUS.VALIDATION_ERROR).toBe(400);
    expect(API_ERROR_STATUS.NOT_FOUND).toBe(404);
    expect(API_ERROR_STATUS.PAYLOAD_TOO_LARGE).toBe(413);
    expect(API_ERROR_STATUS.INTERNAL_ERROR).toBe(500);
    expect(API_ERROR_STATUS.DEPENDENCY_UNAVAILABLE).toBe(503);
  });

  it('serializes a safe error response with requestId', () => {
    const error = new ApiError('NOT_FOUND');
    expect(error.toResponse('req-1')).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'The requested resource was not found.',
        requestId: 'req-1',
      },
    });
  });
});

describe('request id sanitization', () => {
  it('accepts bounded safe values', () => {
    expect(sanitizeIncomingRequestId('abc-123')).toBe('abc-123');
  });

  it('rejects arbitrary unbounded or unsafe values', () => {
    expect(sanitizeIncomingRequestId('has spaces')).toBeUndefined();
    expect(sanitizeIncomingRequestId('a'.repeat(200))).toBeUndefined();
    expect(sanitizeIncomingRequestId('evil\ninjection')).toBeUndefined();
  });
});

describe('parseRequest', () => {
  it('returns validated data', () => {
    expect(parseRequest(systemPingBodySchema, { message: 'ok' })).toEqual({ message: 'ok' });
  });

  it('throws VALIDATION_ERROR for invalid payloads', () => {
    try {
      parseRequest(systemPingBodySchema, { message: '' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).code).toBe('VALIDATION_ERROR');
    }
  });
});
