import { describe, expect, it } from 'vitest';

import {
  desktopExternalAuthPathSchema,
  desktopSignInRequestSchema,
  desktopAuthUserSchema,
} from './auth-schemas.js';

describe('desktop auth schemas', () => {
  it('accepts valid sign-in input', () => {
    const parsed = desktopSignInRequestSchema.safeParse({
      email: 'user@example.com',
      password: 'correct-horse-battery',
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects invalid email and empty password', () => {
    const email = desktopSignInRequestSchema.safeParse({
      email: 'not-an-email',
      password: 'long-enough-password',
    });
    expect(email.success).toBe(false);

    const password = desktopSignInRequestSchema.safeParse({
      email: 'user@example.com',
      password: '',
    });
    expect(password.success).toBe(false);
  });

  it('rejects oversized passwords and unknown fields', () => {
    const oversized = desktopSignInRequestSchema.safeParse({
      email: 'user@example.com',
      password: 'x'.repeat(129),
    });
    expect(oversized.success).toBe(false);

    const extra = desktopSignInRequestSchema.safeParse({
      email: 'user@example.com',
      password: 'correct-horse-battery',
      role: 'admin',
    });
    expect(extra.success).toBe(false);
  });

  it('allowlists external account-management paths only', () => {
    expect(desktopExternalAuthPathSchema.safeParse('register').success).toBe(true);
    expect(desktopExternalAuthPathSchema.safeParse('forgot-password').success).toBe(true);
    expect(desktopExternalAuthPathSchema.safeParse('verify-email').success).toBe(true);
    expect(desktopExternalAuthPathSchema.safeParse('https://evil.example').success).toBe(false);
  });

  it('validates authenticated profile shape', () => {
    expect(
      desktopAuthUserSchema.safeParse({
        id: '550e8400-e29b-41d4-a716-446655440000',
        email: 'user@example.com',
        displayName: 'Ada',
        emailVerified: true,
      }).success,
    ).toBe(true);

    expect(
      desktopAuthUserSchema.safeParse({
        id: 'not-a-uuid',
        email: 'user@example.com',
        displayName: null,
        emailVerified: true,
      }).success,
    ).toBe(false);
  });
});
