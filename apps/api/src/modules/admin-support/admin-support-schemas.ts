import { z } from 'zod';

export const supportUserIdParamSchema = z
  .object({
    userId: z.string().uuid(),
  })
  .strict();
