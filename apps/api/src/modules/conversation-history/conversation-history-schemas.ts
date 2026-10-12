import { z } from 'zod';

const uuidSchema = z.string().uuid();

export const CONVERSATION_HISTORY_REQUEST_KINDS = [
  'assistance',
  'vision',
  'screen_coding',
  'screen_debugging',
] as const;

export const listConversationHistoryQuerySchema = z
  .object({
    q: z.string().trim().max(200).optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const ensureConversationSessionBodySchema = z
  .object({
    sessionId: uuidSchema,
    conversationMode: z.string().trim().min(1).max(64).optional().nullable(),
    startedAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict();

export const endConversationSessionBodySchema = z
  .object({
    endedAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict();

export const recordConversationTurnBodySchema = z
  .object({
    requestId: uuidSchema,
    turnId: uuidSchema.optional(),
    questionText: z.string().trim().min(1).max(8_000),
    answerText: z.string().trim().min(1).max(24_000).nullable(),
    conversationMode: z.string().trim().min(1).max(64).optional().nullable(),
    requestKind: z.enum(CONVERSATION_HISTORY_REQUEST_KINDS).default('assistance'),
    triggerType: z.string().trim().min(1).max(64).optional().nullable(),
    automatic: z.boolean().optional(),
    completedAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict();

export const conversationSessionIdParamsSchema = z
  .object({
    sessionId: uuidSchema,
  })
  .strict();

export type ListConversationHistoryQuery = z.infer<typeof listConversationHistoryQuerySchema>;
export type EnsureConversationSessionBody = z.infer<typeof ensureConversationSessionBodySchema>;
export type EndConversationSessionBody = z.infer<typeof endConversationSessionBodySchema>;
export type RecordConversationTurnBody = z.infer<typeof recordConversationTurnBodySchema>;

export interface ConversationHistorySessionSummary {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly conversationMode: string | null;
  readonly turnCount: number;
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly lastActivityAt: string;
}

export interface ConversationHistoryTurn {
  readonly id: string;
  readonly requestId: string;
  readonly turnIndex: number;
  readonly questionText: string;
  readonly answerText: string | null;
  readonly conversationMode: string | null;
  readonly requestKind: string;
  readonly triggerType: string | null;
  readonly automatic: boolean;
  readonly completedAt: string;
}

export interface ConversationHistorySessionDetail extends ConversationHistorySessionSummary {
  readonly turns: readonly ConversationHistoryTurn[];
}
