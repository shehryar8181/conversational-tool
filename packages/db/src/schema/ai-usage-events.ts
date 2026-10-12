import {
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { users } from './users.js';

/**
 * M37 — one row per actual AI provider attempt.
 * No prompts, answers, transcripts, or secrets.
 */
export const aiUsageEvents = pgTable(
  'ai_usage_events',
  {
    id: uuid('id').primaryKey().notNull(),
    /** Dedup key for the provider attempt (idempotent retries). */
    attemptId: uuid('attempt_id').notNull(),
    correlationId: varchar('correlation_id', { length: 128 }).notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deviceId: uuid('device_id'),
    sessionId: uuid('session_id'),
    feature: varchar('feature', { length: 64 }).notNull(),
    operation: varchar('operation', { length: 64 }).notNull(),
    /** Optional M40 prompt key (stable registry id). Never stores rendered prompt text. */
    promptKey: varchar('prompt_key', { length: 96 }),
    /** Optional M40 version label: "default" or published version number as string. */
    promptVersion: varchar('prompt_version', { length: 32 }),
    /** Optional M41 routing policy operation id. */
    routingPolicyId: varchar('routing_policy_id', { length: 96 }),
    /** Optional M41 routing policy revision (null for source defaults). */
    routingRevision: integer('routing_revision'),
    provider: varchar('provider', { length: 64 }).notNull(),
    model: varchar('model', { length: 128 }).notNull(),
    providerRequestId: varchar('provider_request_id', { length: 191 }),
    outcome: varchar('outcome', { length: 32 }).notNull(),
    measurementSource: varchar('measurement_source', { length: 32 }).notNull(),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    totalTokens: integer('total_tokens'),
    cachedInputTokens: integer('cached_input_tokens'),
    reasoningTokens: integer('reasoning_tokens'),
    /** Provider-reported audio duration for realtime transcription (ms). Not inferred from PCM. */
    audioDurationMs: integer('audio_duration_ms'),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'date' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => [
    uniqueIndex('ai_usage_events_attempt_id_uidx').on(table.attemptId),
    index('ai_usage_events_user_completed_idx').on(table.userId, table.completedAt),
    index('ai_usage_events_completed_at_idx').on(table.completedAt),
    index('ai_usage_events_user_feature_idx').on(table.userId, table.feature),
    index('ai_usage_events_correlation_idx').on(table.correlationId),
  ],
);

export type AiUsageEventRow = typeof aiUsageEvents.$inferSelect;
export type NewAiUsageEventRow = typeof aiUsageEvents.$inferInsert;
