import { z } from 'zod';

export const DESKTOP_PASSWORD_POLICY = {
  minLength: 12,
  maxLength: 128,
} as const;

export const desktopSignInRequestSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address.').max(320),
    password: z.string().min(1, 'Password is required.').max(DESKTOP_PASSWORD_POLICY.maxLength),
  })
  .strict();

export const desktopExternalAuthPathSchema = z.enum([
  'register',
  'forgot-password',
  'verify-email',
]);

export const desktopAuthUserSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    displayName: z.string().nullable(),
    emailVerified: z.boolean(),
  })
  .strict();
