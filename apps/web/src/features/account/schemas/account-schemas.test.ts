import { describe, expect, it } from 'vitest';

import {
  loginFormSchema,
  registerFormSchema,
  resetPasswordFormSchema,
  updateAccountFormSchema,
} from './account-schemas';

describe('account form schemas', () => {
  it('validates login fields', () => {
    expect(loginFormSchema.safeParse({ email: 'bad', password: '' }).success).toBe(false);
    expect(
      loginFormSchema.safeParse({ email: 'user@example.com', password: 'secret' }).success,
    ).toBe(true);
  });

  it('validates registration and password confirmation', () => {
    const invalid = registerFormSchema.safeParse({
      name: 'Ada',
      email: 'ada@example.com',
      password: 'short',
      confirmPassword: 'short',
    });
    expect(invalid.success).toBe(false);

    const mismatch = registerFormSchema.safeParse({
      name: 'Ada',
      email: 'ada@example.com',
      password: 'FAKE_PASSWORD_ok12',
      confirmPassword: 'FAKE_PASSWORD_other',
    });
    expect(mismatch.success).toBe(false);

    const valid = registerFormSchema.safeParse({
      name: 'Ada',
      email: 'ada@example.com',
      password: 'FAKE_PASSWORD_ok12',
      confirmPassword: 'FAKE_PASSWORD_ok12',
    });
    expect(valid.success).toBe(true);
  });

  it('validates profile updates and rejects unsafe avatar schemes', () => {
    expect(
      updateAccountFormSchema.safeParse({
        displayName: '  Ada  ',
        avatarUrl: 'javascript:alert(1)',
      }).success,
    ).toBe(false);
    expect(
      updateAccountFormSchema.safeParse({
        displayName: 'Ada',
        avatarUrl: 'https://cdn.example.com/a.png',
      }).success,
    ).toBe(true);
  });

  it('validates reset password confirmation', () => {
    expect(
      resetPasswordFormSchema.safeParse({
        password: 'FAKE_PASSWORD_ok12',
        confirmPassword: 'nope',
      }).success,
    ).toBe(false);
  });
});
