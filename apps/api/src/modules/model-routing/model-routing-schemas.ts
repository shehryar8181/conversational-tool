import { z } from 'zod';
import { internalModelIdSchema, modelRoutingOperationSchema } from '@project/models';

export const routingOperationParamSchema = z.object({
  operation: modelRoutingOperationSchema,
});

export const publishRoutingPolicyBodySchema = z
  .object({
    primaryModelId: internalModelIdSchema,
    fallbackModelIds: z.array(internalModelIdSchema).max(8).default([]),
    allowFallback: z.boolean(),
    expectedRevision: z.number().int().nonnegative(),
  })
  .strict();
