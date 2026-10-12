import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';

const profileSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  professionalSummary: z.string().nullable(),
  currentRole: z.string().nullable(),
  industry: z.string().nullable(),
  skills: z.array(z.string()),
  projects: z.array(z.object({ title: z.string(), description: z.string() })),
  achievements: z.array(z.string()),
  education: z.string().nullable(),
  goals: z.string().nullable(),
  experiences: z.array(z.unknown()),
  certifications: z.array(z.string()),
  languages: z.array(z.unknown()),
  links: z.array(z.unknown()),
  personalizationEnabled: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const getResponseSchema = z.object({
  data: z.union([
    z.object({ profile: profileSchema }),
    z.object({ profile: z.null(), personalizationEnabled: z.literal(false) }),
  ]),
});

export type ProfessionalProfile = z.infer<typeof profileSchema>;

export interface ProfessionalProfileUpdateInput {
  readonly professionalSummary?: string | null;
  readonly currentRole?: string | null;
  readonly industry?: string | null;
  readonly skills?: string[];
  readonly education?: string | null;
  readonly goals?: string | null;
}

export function createProfessionalProfileService(client: ApiClient = apiClient) {
  return {
    async get(signal?: AbortSignal): Promise<{
      profile: ProfessionalProfile | null;
      personalizationEnabled: boolean;
    }> {
      const payload = await client.get<unknown>('/me/professional-profile', { signal });
      const parsed = getResponseSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error('Invalid professional profile response.');
      }
      if (parsed.data.data.profile === null) {
        return { profile: null, personalizationEnabled: false };
      }
      return {
        profile: parsed.data.data.profile,
        personalizationEnabled: parsed.data.data.profile.personalizationEnabled,
      };
    },

    async upsert(input: ProfessionalProfileUpdateInput, signal?: AbortSignal) {
      const payload = await client.put<{ data: { profile: unknown } }>(
        '/me/professional-profile',
        input,
        { signal },
      );
      const profile = profileSchema.parse(payload.data.profile);
      return profile;
    },

    async setPersonalization(enabled: boolean, signal?: AbortSignal) {
      const payload = await client.patch<{ data: { profile: unknown } }>(
        '/me/professional-profile/personalization',
        { personalizationEnabled: enabled },
        { signal },
      );
      return profileSchema.parse(payload.data.profile);
    },
  };
}

export const professionalProfileService = createProfessionalProfileService();
