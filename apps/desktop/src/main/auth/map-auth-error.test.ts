import { describe, expect, it } from 'vitest';

import { mapAuthFailure } from './map-auth-error.js';

describe('mapAuthFailure', () => {
  it('maps network failures safely', () => {
    expect(mapAuthFailure({ status: 0, bodyText: '', networkError: true })).toEqual({
      errorCode: 'NETWORK',
      message: 'Unable to reach the authentication service.',
    });
  });

  it('maps invalid credentials without leaking response bodies', () => {
    const mapped = mapAuthFailure({
      status: 401,
      bodyText: '{"message":"Invalid email or password","stack":"Error: secret"}',
    });
    expect(mapped.errorCode).toBe('INVALID_CREDENTIALS');
    expect(mapped.message).toBe('Unable to sign in with those credentials.');
    expect(mapped.message).not.toMatch(/stack|secret|Invalid email/i);
  });

  it('maps verification and disabled-account signals', () => {
    expect(
      mapAuthFailure({
        status: 403,
        bodyText: 'Please verify your email before continuing',
      }).errorCode,
    ).toBe('VERIFICATION_REQUIRED');

    expect(
      mapAuthFailure({
        status: 403,
        bodyText: 'Account disabled by administrator',
      }),
    ).toEqual({
      errorCode: 'ACCOUNT_UNAVAILABLE',
      message: 'This account is not available for sign-in.',
    });
  });

  it('maps rate limits and server errors', () => {
    expect(mapAuthFailure({ status: 429, bodyText: 'slow down' }).errorCode).toBe('RATE_LIMITED');
    expect(mapAuthFailure({ status: 503, bodyText: 'upstream boom' })).toEqual({
      errorCode: 'SERVER',
      message: 'The authentication service returned an unexpected error.',
    });
  });
});
