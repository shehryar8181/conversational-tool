import { z } from 'zod';

const screenChangeSourceIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^(screen|window):\d+:\d+$/);

export const screenChangeStartRequestSchema = z
  .object({
    sourceId: screenChangeSourceIdSchema,
  })
  .strict();

export type ScreenChangeStartRequestParsed = z.infer<typeof screenChangeStartRequestSchema>;
