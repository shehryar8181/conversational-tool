import { z } from 'zod';

export const adminUserListQuerySchema = z
  .object({
    q: z.string().trim().max(160).optional(),
    status: z.enum(['ACTIVE', 'DISABLED']).optional(),
    sort: z.enum(['createdAt_desc', 'createdAt_asc', 'email_asc']).default('createdAt_desc'),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export type AdminUserListQuery = z.infer<typeof adminUserListQuerySchema>;

export const adminUserIdParamSchema = z
  .object({
    userId: z.string().uuid(),
  })
  .strict();

export const adminUserSessionParamsSchema = z
  .object({
    userId: z.string().uuid(),
    sessionId: z.string().uuid(),
  })
  .strict();

export const adminUserDeviceParamsSchema = z
  .object({
    userId: z.string().uuid(),
    deviceId: z.string().uuid(),
  })
  .strict();

export const adminUserStatusBodySchema = z
  .object({
    status: z.enum(['ACTIVE', 'DISABLED']),
    expectedStatus: z.enum(['ACTIVE', 'DISABLED']),
    revokeSessions: z.boolean().optional().default(true),
  })
  .strict();

export const adminUserUsageQuerySchema = z
  .object({
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
  })
  .strict();
