import { z } from 'zod';

import { WEB_PASSWORD_POLICY } from '../../../lib/config/public-config';

export const accountProfileSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  emailVerified: z.boolean(),
  createdAt: z.string(),
});

const safeAvatarUrl = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'Avatar URL must use http or https.');

export const updateAccountFormSchema = z
  .object({
    displayName: z.string().trim().min(1, 'Display name is required.').max(120),
    avatarUrl: z.union([safeAvatarUrl, z.literal('')]).optional(),
  })
  .strict();

export const loginFormSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address.'),
    password: z.string().min(1, 'Password is required.'),
  })
  .strict();

export const registerFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Display name is required.').max(120),
    email: z.string().trim().email('Enter a valid email address.'),
    password: z
      .string()
      .min(
        WEB_PASSWORD_POLICY.minLength,
        `Password must be at least ${WEB_PASSWORD_POLICY.minLength} characters.`,
      )
      .max(
        WEB_PASSWORD_POLICY.maxLength,
        `Password must be at most ${WEB_PASSWORD_POLICY.maxLength} characters.`,
      ),
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const forgotPasswordFormSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address.'),
  })
  .strict();

export const resetPasswordFormSchema = z
  .object({
    password: z
      .string()
      .min(
        WEB_PASSWORD_POLICY.minLength,
        `Password must be at least ${WEB_PASSWORD_POLICY.minLength} characters.`,
      )
      .max(
        WEB_PASSWORD_POLICY.maxLength,
        `Password must be at most ${WEB_PASSWORD_POLICY.maxLength} characters.`,
      ),
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });
