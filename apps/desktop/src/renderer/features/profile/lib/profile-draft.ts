import type {
  ProfessionalProfile,
  ProfessionalProfileDraft,
  UpsertProfessionalProfileInput,
} from '../../../../shared/types/professional-profile-types.js';

export const EMPTY_PROFILE_DRAFT: ProfessionalProfileDraft = {
  professionalSummary: '',
  currentRole: '',
  industry: '',
  skillsText: '',
  projectsText: '',
  achievementsText: '',
  education: '',
  goals: '',
};

export function profileToDraft(profile: ProfessionalProfile | null): ProfessionalProfileDraft {
  if (!profile) {
    return { ...EMPTY_PROFILE_DRAFT };
  }
  return {
    professionalSummary: profile.professionalSummary ?? '',
    currentRole: profile.currentRole ?? '',
    industry: profile.industry ?? '',
    skillsText: profile.skills.join('\n'),
    projectsText: profile.projects
      .map((project) => `${project.title} | ${project.description}`)
      .join('\n'),
    achievementsText: profile.achievements.join('\n'),
    education: profile.education ?? '',
    goals: profile.goals ?? '',
  };
}

function lines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function draftToUpsertInput(
  draft: ProfessionalProfileDraft,
): UpsertProfessionalProfileInput {
  const skills = lines(draft.skillsText);
  const achievements = lines(draft.achievementsText);
  const projects = lines(draft.projectsText).map((line) => {
    const [titlePart, ...rest] = line.split('|');
    const title = (titlePart ?? '').trim();
    const description = rest.join('|').trim() || title;
    return { title: title || description, description };
  });

  return {
    professionalSummary: draft.professionalSummary.trim() || null,
    currentRole: draft.currentRole.trim() || null,
    industry: draft.industry.trim() || null,
    skills,
    projects,
    achievements,
    education: draft.education.trim() || null,
    goals: draft.goals.trim() || null,
  };
}

export function draftsEqual(a: ProfessionalProfileDraft, b: ProfessionalProfileDraft): boolean {
  return (
    a.professionalSummary === b.professionalSummary &&
    a.currentRole === b.currentRole &&
    a.industry === b.industry &&
    a.skillsText === b.skillsText &&
    a.projectsText === b.projectsText &&
    a.achievementsText === b.achievementsText &&
    a.education === b.education &&
    a.goals === b.goals
  );
}
