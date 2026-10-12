import { z } from 'zod';

import { promptKeySchema } from '@project/prompts';

export const promptKeyParamSchema = z
  .object({
    promptKey: promptKeySchema,
  })
  .strict();

export const promptDraftBodySchema = z
  .object({
    content: z.string().min(16).max(20_000),
  })
  .strict();

export const promptPreviewBodySchema = z
  .object({
    content: z.string().min(16).max(20_000),
    variables: z.record(z.string(), z.string().max(400)).optional(),
  })
  .strict();

export const promptVersionIdParamSchema = z
  .object({
    versionId: z.string().uuid(),
  })
  .strict();
