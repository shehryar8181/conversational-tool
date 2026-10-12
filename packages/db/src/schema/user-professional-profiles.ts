import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { users } from './users.js';

/** Bounded skill labels supplied explicitly by the user. */
export type ProfessionalProfileSkill = string;

/** Short user-authored project / experience entry. */
export interface ProfessionalProfileProject {
  readonly title: string;
  readonly description: string;
}

/** Employment history entry (M36 resume-derived or user-entered). */
export interface ProfessionalProfileExperience {
  readonly title: string;
  readonly employer: string;
  readonly startDate?: string | null;
  readonly endDate?: string | null;
  readonly summary?: string | null;
}

/** Spoken/written language with optional stated proficiency. */
export interface ProfessionalProfileLanguage {
  readonly name: string;
  readonly proficiency?: string | null;
}

/** Portfolio / professional link explicitly provided by the user. */
export interface ProfessionalProfileLink {
  readonly label: string;
  readonly url: string;
}

/**
 * Explicit user-owned professional context for M19 answer personalization.
 * Account identity (email / display name) stays on `users` — not duplicated here.
 * M36 extends this row with resume-derived fields after explicit user confirmation.
 */
export const userProfessionalProfiles = pgTable(
  'user_professional_profiles',
  {
    id: uuid('id').primaryKey().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    professionalSummary: text('professional_summary'),
    currentRole: varchar('current_role', { length: 120 }),
    industry: varchar('industry', { length: 120 }),
    skills: jsonb('skills').$type<ProfessionalProfileSkill[]>().notNull().default([]),
    projects: jsonb('projects').$type<ProfessionalProfileProject[]>().notNull().default([]),
    achievements: jsonb('achievements').$type<string[]>().notNull().default([]),
    education: text('education'),
    goals: text('goals'),
    /** Employment history (M36). Empty until user confirms resume facts or enters manually. */
    experiences: jsonb('experiences')
      .$type<ProfessionalProfileExperience[]>()
      .notNull()
      .default([]),
    certifications: jsonb('certifications').$type<string[]>().notNull().default([]),
    languages: jsonb('languages').$type<ProfessionalProfileLanguage[]>().notNull().default([]),
    links: jsonb('links').$type<ProfessionalProfileLink[]>().notNull().default([]),
    /** When false, profile facts must not be sent to the answer engine. Default OFF. */
    personalizationEnabled: boolean('personalization_enabled').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => [
    uniqueIndex('user_professional_profiles_user_id_uidx').on(table.userId),
    index('user_professional_profiles_user_id_idx').on(table.userId),
  ],
);

export type UserProfessionalProfileRow = typeof userProfessionalProfiles.$inferSelect;
export type NewUserProfessionalProfileRow = typeof userProfessionalProfiles.$inferInsert;
