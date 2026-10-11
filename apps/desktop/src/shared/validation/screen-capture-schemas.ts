import { z } from 'zod';

const screenCaptureSourceIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^(screen|window):\d+:\d+$/);

export const screenCaptureCaptureRequestSchema = z
  .object({
    sourceId: screenCaptureSourceIdSchema,
  })
  .strict();

export type ScreenCaptureCaptureRequestParsed = z.infer<typeof screenCaptureCaptureRequestSchema>;
