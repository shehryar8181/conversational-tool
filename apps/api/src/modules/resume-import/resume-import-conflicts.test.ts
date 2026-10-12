import { describe, expect, it } from 'vitest';

import type { UserProfessionalProfileRow } from '@project/db';

import { detectProfileConflicts } from './resume-import-service.js';

function profile(partial: Partial<UserProfessionalProfileRow>): UserProfessionalProfileRow {
  const now = new Date();
  return {
    id: '11111111-1111-1111-1111-111111111111',
    userId: '22222222-2222-2222-2222-222222222222',
    professionalSummary: null,
    currentRole: null,
    industry: null,
    skills: [],
    projects: [],
    achievements: [],
    education: null,
    goals: null,
    experiences: [],
    certifications: [],
    languages: [],
    links: [],
    personalizationEnabled: false,
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}

describe('detectProfileConflicts', () => {
  it('returns no conflicts when there is no existing profile', () => {
    expect(
      detectProfileConflicts(null, {
        professionalSummary: 'New summary',
        skills: ['Go'],
      }),
    ).toEqual([]);
  });

  it('flags differing non-empty fields and ignores identical values', () => {
    const existing = profile({
      professionalSummary: 'Old summary',
      currentRole: 'Engineer',
      skills: ['TypeScript'],
    });
    const conflicts = detectProfileConflicts(existing, {
      professionalSummary: 'New summary',
      currentRole: 'Engineer',
      skills: ['Go'],
    });
    expect(conflicts.map((item) => item.field).sort()).toEqual(['professionalSummary', 'skills']);
  });

  it('does not conflict when existing field is empty', () => {
    const existing = profile({ professionalSummary: null, skills: [] });
    expect(
      detectProfileConflicts(existing, {
        professionalSummary: 'Only incoming',
        skills: ['Rust'],
      }),
    ).toEqual([]);
  });
});
