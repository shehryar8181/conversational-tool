import { z } from 'zod';

export const environmentNameSchema = z.enum(['development', 'test', 'production']);

export const serviceNameSchema = z.enum(['api', 'worker', 'web', 'admin', 'desktop']);

export const healthStatusSchema = z.object({
  status: z.enum(['ok', 'degraded', 'error']),
  service: serviceNameSchema,
  environment: environmentNameSchema,
});

export type HealthStatusInput = z.infer<typeof healthStatusSchema>;
