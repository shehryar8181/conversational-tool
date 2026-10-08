import { z } from 'zod';

export const sessionIdParamsSchema = z.object({
  sessionId: z.string().uuid(),
});

export const sessionResponseSchema = z.object({
  id: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  isCurrent: z.boolean(),
});

export type SessionResponse = z.infer<typeof sessionResponseSchema>;
