import { eq } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import {
  userProfessionalProfiles,
  type ProfessionalProfileExperience,
  type ProfessionalProfileLanguage,
  type ProfessionalProfileLink,
  type ProfessionalProfileProject,
  type UserProfessionalProfileRow,
} from '../schema/user-professional-profiles.js';

type DbExecutor = AppDatabase | TransactionClient;

export interface UpsertProfessionalProfileInput {
  readonly professionalSummary?: string | null;
  readonly currentRole?: string | null;
  readonly industry?: string | null;
  readonly skills?: readonly string[];
  readonly projects?: readonly ProfessionalProfileProject[];
  readonly achievements?: readonly string[];
  readonly education?: string | null;
  readonly goals?: string | null;
  readonly experiences?: readonly ProfessionalProfileExperience[];
  readonly certifications?: readonly string[];
  readonly languages?: readonly ProfessionalProfileLanguage[];
  readonly links?: readonly ProfessionalProfileLink[];
  readonly personalizationEnabled?: boolean;
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === undefined) {
    return null;
  }
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export class ProfessionalProfileRepository {
  constructor(private readonly db: DbExecutor) {}

  async findByOwner(userId: string): Promise<UserProfessionalProfileRow | null> {
    const [row] = await this.db
      .select()
      .from(userProfessionalProfiles)
      .where(eq(userProfessionalProfiles.userId, userId))
      .limit(1);
    return row ?? null;
  }

  async upsertForOwner(
    userId: string,
    input: UpsertProfessionalProfileInput,
  ): Promise<UserProfessionalProfileRow> {
    const now = utcNow();
    const existing = await this.findByOwner(userId);

    const next = {
      professionalSummary:
        input.professionalSummary !== undefined
          ? normalizeOptionalText(input.professionalSummary)
          : (existing?.professionalSummary ?? null),
      currentRole:
        input.currentRole !== undefined
          ? normalizeOptionalText(input.currentRole)
          : (existing?.currentRole ?? null),
      industry:
        input.industry !== undefined
          ? normalizeOptionalText(input.industry)
          : (existing?.industry ?? null),
      skills: input.skills !== undefined ? [...input.skills] : (existing?.skills ?? []),
      projects: input.projects !== undefined ? [...input.projects] : (existing?.projects ?? []),
      achievements:
        input.achievements !== undefined ? [...input.achievements] : (existing?.achievements ?? []),
      education:
        input.education !== undefined
          ? normalizeOptionalText(input.education)
          : (existing?.education ?? null),
      goals:
        input.goals !== undefined ? normalizeOptionalText(input.goals) : (existing?.goals ?? null),
      experiences:
        input.experiences !== undefined ? [...input.experiences] : (existing?.experiences ?? []),
      certifications:
        input.certifications !== undefined
          ? [...input.certifications]
          : (existing?.certifications ?? []),
      languages: input.languages !== undefined ? [...input.languages] : (existing?.languages ?? []),
      links: input.links !== undefined ? [...input.links] : (existing?.links ?? []),
      personalizationEnabled:
        input.personalizationEnabled !== undefined
          ? input.personalizationEnabled
          : (existing?.personalizationEnabled ?? false),
    };

    try {
      if (existing) {
        const [row] = await this.db
          .update(userProfessionalProfiles)
          .set({
            ...next,
            updatedAt: now,
          })
          .where(eq(userProfessionalProfiles.userId, userId))
          .returning();
        if (!row) {
          throw new DatabaseError('UNKNOWN', 'Failed to update professional profile.');
        }
        return row;
      }

      const [row] = await this.db
        .insert(userProfessionalProfiles)
        .values({
          id: createId(),
          userId,
          ...next,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      if (!row) {
        throw new DatabaseError('UNKNOWN', 'Failed to create professional profile.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async setPersonalizationEnabled(
    userId: string,
    enabled: boolean,
  ): Promise<UserProfessionalProfileRow> {
    return this.upsertForOwner(userId, { personalizationEnabled: enabled });
  }

  async deleteForOwner(userId: string): Promise<boolean> {
    try {
      const deleted = await this.db
        .delete(userProfessionalProfiles)
        .where(eq(userProfessionalProfiles.userId, userId))
        .returning({ id: userProfessionalProfiles.id });
      return deleted.length > 0;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }
}
