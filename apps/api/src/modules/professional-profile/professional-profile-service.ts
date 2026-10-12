import {
  ProfessionalProfileRepository,
  type AppDatabase,
  type UserProfessionalProfileRow,
} from '@project/db';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';
import type {
  PersonalizationPreferenceBody,
  ProfessionalProfileGetResponse,
  ProfessionalProfileResponse,
  UpsertProfessionalProfileBody,
} from './professional-profile-schemas.js';

function toResponse(row: UserProfessionalProfileRow): ProfessionalProfileResponse {
  return {
    id: row.id,
    userId: row.userId,
    professionalSummary: row.professionalSummary,
    currentRole: row.currentRole,
    industry: row.industry,
    skills: [...row.skills],
    projects: row.projects.map((project) => ({
      title: project.title,
      description: project.description,
    })),
    achievements: [...row.achievements],
    education: row.education,
    goals: row.goals,
    experiences: (row.experiences ?? []).map((experience) => ({
      title: experience.title,
      employer: experience.employer,
      startDate: experience.startDate ?? null,
      endDate: experience.endDate ?? null,
      summary: experience.summary ?? null,
    })),
    certifications: [...(row.certifications ?? [])],
    languages: (row.languages ?? []).map((language) => ({
      name: language.name,
      proficiency: language.proficiency ?? null,
    })),
    links: (row.links ?? []).map((link) => ({
      label: link.label,
      url: link.url,
    })),
    personalizationEnabled: row.personalizationEnabled,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class ProfessionalProfileService {
  constructor(private readonly db: AppDatabase) {}

  async getForUser(userId: string): Promise<ProfessionalProfileGetResponse> {
    try {
      const repo = new ProfessionalProfileRepository(this.db);
      const row = await repo.findByOwner(userId);
      if (!row) {
        return { profile: null, personalizationEnabled: false };
      }
      return { profile: toResponse(row) };
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async upsertForUser(
    userId: string,
    input: UpsertProfessionalProfileBody,
  ): Promise<ProfessionalProfileResponse> {
    try {
      const repo = new ProfessionalProfileRepository(this.db);
      const row = await repo.upsertForOwner(userId, input);
      return toResponse(row);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async setPersonalization(
    userId: string,
    input: PersonalizationPreferenceBody,
  ): Promise<ProfessionalProfileResponse> {
    try {
      const repo = new ProfessionalProfileRepository(this.db);
      const row = await repo.setPersonalizationEnabled(userId, input.personalizationEnabled);
      return toResponse(row);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async deleteForUser(userId: string): Promise<{ deleted: boolean }> {
    try {
      const repo = new ProfessionalProfileRepository(this.db);
      const deleted = await repo.deleteForOwner(userId);
      return { deleted };
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  /**
   * Server-side read for answer personalization. Returns null when disabled,
   * missing, or on failure (caller must not invent profile facts).
   */
  async getPersonalizationContext(userId: string): Promise<UserProfessionalProfileRow | null> {
    try {
      const repo = new ProfessionalProfileRepository(this.db);
      const row = await repo.findByOwner(userId);
      if (!row || !row.personalizationEnabled) {
        return null;
      }
      return row;
    } catch {
      // Fail closed: never attach stale/other-user profile data.
      throw new ApiError('INTERNAL_ERROR', 'Unable to load professional profile context.');
    }
  }
}
