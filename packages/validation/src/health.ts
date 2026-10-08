import { z } from 'zod';

import { environmentNameSchema, serviceNameSchema } from './identity.js';

export const dependencyStatusSchema = z.enum(['ok', 'error']);

export const healthStatusSchema = z.object({
  status: z.enum(['ok', 'degraded', 'error']),
  service: serviceNameSchema,
  environment: environmentNameSchema,
  dependencies: z
    .object({
      database: dependencyStatusSchema,
      redis: dependencyStatusSchema,
    })
    .optional(),
});

export const livenessStatusSchema = z.object({
  status: z.literal('ok'),
  service: serviceNameSchema,
  environment: environmentNameSchema,
});

export type HealthStatusInput = z.infer<typeof healthStatusSchema>;
export type LivenessStatusInput = z.infer<typeof livenessStatusSchema>;
