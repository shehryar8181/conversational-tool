import type {
  ProfessionalProfile,
  ProfessionalProfileDraft,
  UpsertProfessionalProfileInput,
} from '../../../../shared/types/professional-profile-types.js';
import type { ResumeStructuredDraft } from '../../../../shared/types/resume-import-types.js';

export const EMPTY_PROFILE_DRAFT: ProfessionalProfileDraft = {
  professionalSummary: '',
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
    experiencesText: (profile.experiences ?? [])
      .map((experience) => {
        const dates = [experience.startDate, experience.endDate]
          .map((part) => (typeof part === 'string' ? part.trim() : ''))
          .filter(Boolean)
          .join('-');
        return [experience.employer, experience.title, dates, experience.summary ?? '']
          .map((part) => String(part).trim())
          .join(' | ');
      })
      .join('\n'),
    certificationsText: (profile.certifications ?? []).join('\n'),
    languagesText: (profile.languages ?? [])
      .map((language) =>
        language.proficiency?.trim()
          ? `${language.name} | ${language.proficiency}`
          : language.name,
      )
      .join('\n'),
    linksText: (profile.links ?? [])
      .map((link) => `${link.label} | ${link.url}`)
      .join('\n'),
  };
}

export function resumeDraftToProfileDraft(draft: ResumeStructuredDraft | null): ProfessionalProfileDraft {
  if (!draft) {
    return { ...EMPTY_PROFILE_DRAFT };
  }
  return {
    professionalSummary: draft.professionalSummary ?? '',
    currentRole: draft.currentRole ?? '',
    industry: draft.industry ?? '',
    skillsText: (draft.skills ?? []).join('\n'),
    projectsText: (draft.projects ?? [])
      .map((project) => `${project.title} | ${project.description}`)
      .join('\n'),
    achievementsText: (draft.achievements ?? []).join('\n'),
    education: draft.education ?? '',
    goals: draft.goals ?? '',
    experiencesText: (draft.experiences ?? [])
      .map((experience) => {
        const dates = [experience.startDate, experience.endDate]
          .map((part) => (typeof part === 'string' ? part.trim() : ''))
          .filter(Boolean)
          .join('-');
        return [experience.employer, experience.title, dates, experience.summary ?? '']
          .map((part) => String(part).trim())
          .join(' | ');
      })
      .join('\n'),
    certificationsText: (draft.certifications ?? []).join('\n'),
    languagesText: (draft.languages ?? [])
      .map((language) =>
        language.proficiency?.trim()
          ? `${language.name} | ${language.proficiency}`
          : language.name,
      )
      .join('\n'),
    linksText: (draft.links ?? []).map((link) => `${link.label} | ${link.url}`).join('\n'),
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
  const experiences = lines(draft.experiencesText).map((line) => {
    const parts = line.split('|').map((part) => part.trim());
    const employer = parts[0] || 'Unknown';
    const title = parts[1] || employer;
    const dates = (parts[2] ?? '').split('-').map((part) => part.trim());
    const summary = parts.slice(3).join(' | ').trim() || null;
    return {
      employer,
      title,
      startDate: dates[0] || null,
      endDate: dates[1] || null,
      summary,
    };
  });
  const certifications = lines(draft.certificationsText);
  const languages = lines(draft.languagesText).map((line) => {
    const [namePart, ...rest] = line.split('|');
    return {
      name: (namePart ?? '').trim(),
      proficiency: rest.join('|').trim() || null,
    };
  });
  const links = lines(draft.linksText).map((line) => {
    const [labelPart, ...rest] = line.split('|');
    const label = (labelPart ?? '').trim();
    const url = rest.join('|').trim() || label;
    return { label: label || url, url };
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
    experiences,
    certifications,
    languages,
    links,
  };
}

export function draftToResumeStructuredDraft(
  draft: ProfessionalProfileDraft,
): ResumeStructuredDraft {
  const upsert = draftToUpsertInput(draft);
  return {
    professionalSummary: upsert.professionalSummary ?? null,
    currentRole: upsert.currentRole ?? null,
    industry: upsert.industry ?? null,
    skills: upsert.skills ?? [],
    projects: upsert.projects ?? [],
    achievements: upsert.achievements ?? [],
    education: upsert.education ?? null,
    goals: upsert.goals ?? null,
    experiences: upsert.experiences ?? [],
    certifications: upsert.certifications ?? [],
    languages: upsert.languages ?? [],
    links: upsert.links ?? [],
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
    a.goals === b.goals &&
    a.experiencesText === b.experiencesText &&
    a.certificationsText === b.certificationsText &&
    a.languagesText === b.languagesText &&
    a.linksText === b.linksText
  );
}
