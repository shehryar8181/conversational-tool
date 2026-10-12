import { z } from 'zod';

const uuidSchema = z.string().uuid();

export const desktopConversationHistoryListSchema = z
  .object({
    q: z.string().trim().max(200).optional(),
    page: z.number().int().min(1).max(10_000).optional(),
    pageSize: z.number().int().min(1).max(50).optional(),
  })
  .strict();

export const desktopEnsureConversationHistorySessionSchema = z
  .object({
    sessionId: uuidSchema,
    conversationMode: z.string().trim().min(1).max(64).nullable().optional(),
    startedAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict();

export const desktopEndConversationHistorySessionSchema = z
  .object({
    sessionId: uuidSchema,
    endedAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict();

export const desktopRecordConversationHistoryTurnSchema = z
  .object({
    sessionId: uuidSchema,
    requestId: uuidSchema,
    turnId: uuidSchema.optional(),
    questionText: z.string().trim().min(1).max(8_000),
    answerText: z.string().trim().min(1).max(24_000).nullable(),
    conversationMode: z.string().trim().min(1).max(64).nullable().optional(),
    requestKind: z
      .enum(['assistance', 'vision', 'screen_coding', 'screen_debugging'])
      .optional(),
    triggerType: z.string().trim().min(1).max(64).nullable().optional(),
    automatic: z.boolean().optional(),
    completedAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict();

export const desktopConversationHistorySessionIdSchema = z
  .object({
    sessionId: uuidSchema,
  })
  .strict();
