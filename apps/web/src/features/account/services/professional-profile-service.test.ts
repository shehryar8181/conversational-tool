import { describe, expect, it, vi } from 'vitest';

import { createProfessionalProfileService } from './professional-profile-service';

const sampleProfile = {
  id: '11111111-1111-4111-8111-111111111111',
  userId: '22222222-2222-4222-8222-222222222222',
  professionalSummary: 'Engineer',
  currentRole: 'Developer',
  industry: 'Software',
  skills: ['TypeScript'],
  projects: [],
  achievements: [],
  education: null,
  goals: null,
  experiences: [],
  certifications: [],
  languages: [],
  links: [],
  personalizationEnabled: false,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

describe('professionalProfileService (M45)', () => {
  it('loads absence payload with personalization off', async () => {
    const get = vi.fn().mockResolvedValue({
      data: { profile: null, personalizationEnabled: false },
    });
    const service = createProfessionalProfileService({ get } as never);
    const result = await service.get();
    expect(result.profile).toBeNull();
    expect(result.personalizationEnabled).toBe(false);
  });

  it('upserts without forcing personalization on', async () => {
    const put = vi.fn().mockResolvedValue({ data: { profile: sampleProfile } });
    const service = createProfessionalProfileService({ put } as never);
    const profile = await service.upsert({ currentRole: 'Developer' });
    expect(profile.personalizationEnabled).toBe(false);
    expect(put).toHaveBeenCalledWith(
      '/me/professional-profile',
      { currentRole: 'Developer' },
      expect.any(Object),
    );
  });
});
