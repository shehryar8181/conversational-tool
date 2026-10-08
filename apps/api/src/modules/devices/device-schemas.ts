import { z } from 'zod';

export const devicePlatformSchema = z.enum(['WINDOWS', 'MACOS', 'LINUX']);

export const registerDeviceSchema = z
  .object({
    clientInstanceId: z.string().uuid(),
    name: z.string().trim().min(1).max(120),
    platform: devicePlatformSchema,
    appVersion: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema>;

export const updateDeviceSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
  })
  .strict();

export type UpdateDeviceInput = z.infer<typeof updateDeviceSchema>;

export const deviceHeartbeatSchema = z
  .object({
    appVersion: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export type DeviceHeartbeatInput = z.infer<typeof deviceHeartbeatSchema>;

export const deviceIdParamsSchema = z.object({
  deviceId: z.string().uuid(),
});

export const deviceResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  platform: devicePlatformSchema,
  appVersion: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  lastSeenAt: z.string().datetime().nullable(),
  revokedAt: z.string().datetime().nullable(),
  status: z.enum(['ACTIVE', 'REVOKED']),
});

export type DeviceResponse = z.infer<typeof deviceResponseSchema>;
