import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { users } from './users.js';

/**
 * Temporary resume/CV import state (M36).
 * Original files are not retained; extracted text is cleared after confirm/discard/expiry.
 */
export type ResumeImportStatus =
  | 'extracted'
  | 'analyzed'
  | 'failed'
  | 'discarded'
  | 'saved';

/** Structured extraction draft awaiting user review — never auto-merged into the profile. */
export interface ResumeStructuredDraft {
  readonly professionalSummary?: string | null;
  readonly currentRole?: string | null;
  readonly industry?: string | null;
  readonly skills?: readonly string[];
  readonly experiences?: readonly {
    readonly title: string;
    readonly employer: string;
    readonly startDate?: string | null;
    readonly endDate?: string | null;
    readonly summary?: string | null;
  }[];
  readonly projects?: readonly { readonly title: string; readonly description: string }[];
  readonly achievements?: readonly string[];
  readonly education?: string | null;
  readonly certifications?: readonly string[];
  readonly languages?: readonly { readonly name: string; readonly proficiency?: string | null }[];
  readonly links?: readonly { readonly label: string; readonly url: string }[];
  readonly goals?: string | null;
  readonly sourceNotes?: readonly string[];
}

export const resumeImports = pgTable(
  'resume_imports',
  {
    id: uuid('id').primaryKey().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    status: varchar('status', { length: 32 }).$type<ResumeImportStatus>().notNull(),
    originalFilename: varchar('original_filename', { length: 255 }).notNull(),
    contentType: varchar('content_type', { length: 120 }).notNull(),
    byteSize: integer('byte_size').notNull(),
    /** Cleared after save/discard; never log this column. */
    extractedText: text('extracted_text'),
    extractedTextLength: integer('extracted_text_length').notNull().default(0),
    structuredDraft: jsonb('structured_draft').$type<ResumeStructuredDraft | null>(),
    failureCode: varchar('failure_code', { length: 64 }),
    failureMessage: varchar('failure_message', { length: 400 }),
    /** Set only after the user explicitly authorizes provider analysis. */
    aiConsentAt: timestamp('ai_consent_at', { withTimezone: true, mode: 'date' }),
    analyzedAt: timestamp('analyzed_at', { withTimezone: true, mode: 'date' }),
    savedAt: timestamp('saved_at', { withTimezone: true, mode: 'date' }),
    discardedAt: timestamp('discarded_at', { withTimezone: true, mode: 'date' }),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => [
    index('resume_imports_user_id_idx').on(table.userId),
    index('resume_imports_user_status_idx').on(table.userId, table.status),
    uniqueIndex('resume_imports_user_id_id_uidx').on(table.userId, table.id),
  ],
);

export type ResumeImportRow = typeof resumeImports.$inferSelect;
export type NewResumeImportRow = typeof resumeImports.$inferInsert;
