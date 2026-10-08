import { z } from 'zod';

/**
 * Conventions for future versioned API responses.
 * Health endpoints keep their dedicated machine-readable shapes.
 */
export const resourceResponseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({
    data: dataSchema,
  });

export const collectionResponseSchema = <T extends z.ZodType>(itemSchema: T) =>
  z.object({
    data: z.array(itemSchema),
    meta: z
      .object({
        total: z.number().int().nonnegative().optional(),
      })
      .optional(),
  });

export const systemPingBodySchema = z.object({
  message: z.string().min(1).max(200),
});

export type SystemPingBody = z.infer<typeof systemPingBodySchema>;
