import { z } from 'zod';

export const accountProfileResponseSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  emailVerified: z.boolean(),
  createdAt: z.string().datetime(),
});

export type AccountProfileResponse = z.infer<typeof accountProfileResponseSchema>;

const SAFE_AVATAR_URL = z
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

export const updateAccountProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(120).optional(),
    avatarUrl: z.union([SAFE_AVATAR_URL, z.null()]).optional(),
  })
  .strict();

export type UpdateAccountProfileInput = z.infer<typeof updateAccountProfileSchema>;
