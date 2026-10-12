import { describe, expect, it } from 'vitest';

import { draftToUpsertInput, profileToDraft } from './profile-draft.js';

describe('profile draft helpers', () => {
  it('round-trips skills and projects without inventing values', () => {
    const draft = profileToDraft({
      id: '550e8400-e29b-41d4-a716-446655440000',
      userId: '550e8400-e29b-41d4-a716-446655440001',
      professionalSummary: 'Summary',
      currentRole: 'Engineer',
      industry: 'Tools',
      skills: ['TypeScript', 'Redis'],
      projects: [{ title: 'Bridge', description: 'Audio relay' }],
      achievements: ['Latency win'],
      education: 'BSc',
      goals: 'Clarity',
      experiences: [
        {
          title: 'Engineer',
          employer: 'Acme',
          startDate: '2020',
          endDate: '2024',
          summary: 'APIs',
        },
      ],
      certifications: ['AWS SAA'],
      languages: [{ name: 'English', proficiency: 'Fluent' }],
      links: [{ label: 'GitHub', url: 'https://github.com/example' }],
      personalizationEnabled: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    expect(draft.skillsText).toContain('TypeScript');
    expect(draft.projectsText).toContain('Bridge | Audio relay');
    expect(draft.experiencesText).toContain('Acme');
    expect(draft.certificationsText).toContain('AWS SAA');

    const input = draftToUpsertInput(draft);
    expect(input.skills).toEqual(['TypeScript', 'Redis']);
    expect(input.projects).toEqual([{ title: 'Bridge', description: 'Audio relay' }]);
    expect(input.professionalSummary).toBe('Summary');
    expect(input.experiences?.[0]?.employer).toBe('Acme');
  });

  it('maps blank optional fields to null', () => {
    const input = draftToUpsertInput({
      professionalSummary: '  ',
      currentRole: '',
      industry: '',
      skillsText: '',
      projectsText: '',
      achievementsText: '',
      education: '',
      goals: '',
      experiencesText: '',
      certificationsText: '',
      languagesText: '',
      linksText: '',
    });
    expect(input.professionalSummary).toBeNull();
    expect(input.skills).toEqual([]);
    expect(input.projects).toEqual([]);
    expect(input.experiences).toEqual([]);
  });
});
