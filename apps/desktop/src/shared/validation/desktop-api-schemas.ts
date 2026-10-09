import { z } from 'zod';

export const alwaysOnTopPayloadSchema = z
  .object({
    enabled: z.boolean(),
  })
  .strict();

export const emptyPayloadSchema = z.undefined().or(z.void()).or(z.null());

export const windowBoundsSchema = z
  .object({
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().positive(),
    height: z.number().finite().positive(),
  })
  .strict();

export const persistedWindowSettingsSchema = z
  .object({
    alwaysOnTop: z.boolean(),
    bounds: windowBoundsSchema.nullable(),
  })
  .strict();

export type AlwaysOnTopPayload = z.infer<typeof alwaysOnTopPayloadSchema>;
