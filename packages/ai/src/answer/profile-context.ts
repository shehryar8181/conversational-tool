/**
 * M19 — deterministic, bounded selection of user-supplied professional facts
 * for answer personalization. No extra model call.
 */

import { isBehavioralQuestion } from './behavioral-interview-policy.js';

export interface UserProfileFacts {
  readonly professionalSummary?: string | null;
  readonly currentRole?: string | null;
  readonly industry?: string | null;
  readonly skills?: readonly string[];
  readonly projects?: readonly { readonly title: string; readonly description: string }[];
  readonly achievements?: readonly string[];
  readonly education?: string | null;
  readonly goals?: string | null;
  /** M36 employment history — only user-confirmed facts. */
  readonly experiences?: readonly {
    readonly title: string;
    readonly employer: string;
    readonly startDate?: string | null;
    readonly endDate?: string | null;
    readonly summary?: string | null;
  }[];
  readonly certifications?: readonly string[];
  readonly languages?: readonly { readonly name: string; readonly proficiency?: string | null }[];
  readonly links?: readonly { readonly label: string; readonly url: string }[];
  readonly personalizationEnabled: boolean;
}

export type ProfileContextCategory =
  'background' | 'skills' | 'projects' | 'achievements' | 'education' | 'goals' | 'none';

export interface SelectedProfileContext {
  readonly categories: readonly ProfileContextCategory[];
  readonly lines: readonly string[];
  readonly estimatedChars: number;
}

export const MAX_PROFILE_CONTEXT_CHARS = 1_400;

const BACKGROUND_RE =
  /\b(background|experience|yourself|about you|tell me about|who are you|career|role|position|job|what do you do|industry|domain)\b/i;
const SKILLS_RE =
  /\b(skills?|technolog\w*|stack|proficien\w*|expert\w*|familiar with|have you used|do you know|frameworks?|languages?|tools?)\b/i;
const PROJECT_RE =
  /\b(project|built|implement|shipped|worked on|contribution|system you|application you|product you)\b/i;
const ACHIEVEMENT_RE =
  /\b(accomplish|achievement|proud|impact|outcome|result|success|metric|kpi|improved|reduced|increased)\b/i;
const EDUCATION_RE =
  /\b(education|degree|university|college|certificat|qualified|qualification|studied|school)\b/i;
const GOALS_RE = /\b(goal|improve|growth|learn|aspir|next step|career path|looking to)\b/i;

function hasContent(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function profileIsEmpty(profile: UserProfileFacts): boolean {
  return (
    !hasContent(profile.professionalSummary) &&
    !hasContent(profile.currentRole) &&
    !hasContent(profile.industry) &&
    (profile.skills?.length ?? 0) === 0 &&
    (profile.projects?.length ?? 0) === 0 &&
    (profile.achievements?.length ?? 0) === 0 &&
    !hasContent(profile.education) &&
    !hasContent(profile.goals) &&
    (profile.experiences?.length ?? 0) === 0 &&
    (profile.certifications?.length ?? 0) === 0 &&
    (profile.languages?.length ?? 0) === 0 &&
    (profile.links?.length ?? 0) === 0
  );
}

export function classifyProfileRelevance(questionText: string): ProfileContextCategory[] {
  const categories: ProfileContextCategory[] = [];
  if (BACKGROUND_RE.test(questionText)) {
    categories.push('background');
  }
  if (SKILLS_RE.test(questionText)) {
    categories.push('skills');
  }
  if (PROJECT_RE.test(questionText)) {
    categories.push('projects');
  }
  if (ACHIEVEMENT_RE.test(questionText)) {
    categories.push('achievements');
  }
  if (EDUCATION_RE.test(questionText)) {
    categories.push('education');
  }
  if (GOALS_RE.test(questionText)) {
    categories.push('goals');
  }
  // M20: behavioral experience questions need projects/achievements/background when available.
  // Skills alone are never enough for a truthful STAR story (selection still labels them carefully).
  if (isBehavioralQuestion(questionText)) {
    if (!categories.includes('background')) {
      categories.push('background');
    }
    if (!categories.includes('projects')) {
      categories.push('projects');
    }
    if (!categories.includes('achievements')) {
      categories.push('achievements');
    }
  }
  if (categories.length === 0) {
    // Soft default for interview-style "tell me about yourself" variants already covered.
    // Pure factual/technical questions get no profile context.
    return ['none'];
  }
  return categories;
}

function skillMatchesQuestion(skill: string, questionText: string): boolean {
  const needle = skill.trim().toLowerCase();
  if (needle.length < 2) {
    return false;
  }
  return questionText.toLowerCase().includes(needle);
}

function projectMatchesQuestion(
  project: { title: string; description: string },
  questionText: string,
): boolean {
  const q = questionText.toLowerCase();
  const title = project.title.toLowerCase();
  if (title.length >= 3 && q.includes(title)) {
    return true;
  }
  const tokens = `${project.title} ${project.description}`
    .toLowerCase()
    .split(/[^a-z0-9+#.]/i)
    .filter((token) => token.length >= 4);
  let hits = 0;
  for (const token of tokens) {
    if (q.includes(token)) {
      hits += 1;
      if (hits >= 2) {
        return true;
      }
    }
  }
  return false;
}

function pushBounded(lines: string[], line: string, budget: { remaining: number }): boolean {
  const next = line.trim();
  if (!next) {
    return true;
  }
  const cost = next.length + 1;
  if (cost > budget.remaining) {
    return false;
  }
  lines.push(next);
  budget.remaining -= cost;
  return true;
}

/**
 * Select relevant, bounded profile facts for the current question.
 * Returns null when personalization is off, profile empty, or nothing relevant.
 */
export function selectProfileContext(
  profile: UserProfileFacts | null | undefined,
  questionText: string,
): SelectedProfileContext | null {
  if (!profile || !profile.personalizationEnabled || profileIsEmpty(profile)) {
    return null;
  }

  const categories = classifyProfileRelevance(questionText);
  if (categories.length === 1 && categories[0] === 'none') {
    return null;
  }

  const lines: string[] = [];
  const budget = { remaining: MAX_PROFILE_CONTEXT_CHARS };
  const used = new Set<ProfileContextCategory>();

  const includeBackground = categories.includes('background');
  const includeSkills = categories.includes('skills');
  const includeProjects = categories.includes('projects') || includeSkills || includeBackground;
  const includeAchievements = categories.includes('achievements') || includeBackground;
  const includeEducation = categories.includes('education');
  const includeGoals = categories.includes('goals');

  if (includeBackground) {
    used.add('background');
    if (hasContent(profile.currentRole)) {
      pushBounded(lines, `Current role (user-provided): ${profile.currentRole.trim()}`, budget);
    }
    if (hasContent(profile.industry)) {
      pushBounded(lines, `Industry/domain (user-provided): ${profile.industry.trim()}`, budget);
    }
    if (hasContent(profile.professionalSummary)) {
      pushBounded(
        lines,
        `Professional summary (user-provided): ${profile.professionalSummary.trim()}`,
        budget,
      );
    }
    if (profile.experiences && profile.experiences.length > 0) {
      for (const experience of profile.experiences.slice(0, 4)) {
        const dates = [experience.startDate, experience.endDate]
          .map((part) => (typeof part === 'string' ? part.trim() : ''))
          .filter(Boolean)
          .join('–');
        const summary =
          typeof experience.summary === 'string' && experience.summary.trim()
            ? ` — ${experience.summary.trim()}`
            : '';
        const datePart = dates ? ` (${dates})` : '';
        if (
          !pushBounded(
            lines,
            `Experience (user-provided): ${experience.title.trim()} at ${experience.employer.trim()}${datePart}${summary}`,
            budget,
          )
        ) {
          break;
        }
      }
    }
  }

  if (includeSkills && profile.skills && profile.skills.length > 0) {
    used.add('skills');
    const matched = profile.skills.filter((skill) => skillMatchesQuestion(skill, questionText));
    const skillsToUse = matched.length > 0 ? matched : [...profile.skills].slice(0, 8);
    pushBounded(
      lines,
      `Skills (user-provided; not proof of specific project ownership): ${skillsToUse.join(', ')}`,
      budget,
    );
  }

  if (includeProjects && profile.projects && profile.projects.length > 0) {
    used.add('projects');
    const matched = profile.projects.filter((project) =>
      projectMatchesQuestion(project, questionText),
    );
    const projectsToUse =
      matched.length > 0
        ? matched.slice(0, 4)
        : includeBackground
          ? profile.projects.slice(0, 3)
          : [];
    for (const project of projectsToUse) {
      if (
        !pushBounded(
          lines,
          `Project (user-provided): ${project.title.trim()} — ${project.description.trim()}`,
          budget,
        )
      ) {
        break;
      }
    }
  }

  if (includeAchievements && profile.achievements && profile.achievements.length > 0) {
    used.add('achievements');
    for (const achievement of profile.achievements.slice(0, 4)) {
      if (
        !pushBounded(
          lines,
          `Achievement/responsibility (user-provided): ${achievement.trim()}`,
          budget,
        )
      ) {
        break;
      }
    }
  }

  if (includeEducation && hasContent(profile.education)) {
    used.add('education');
    pushBounded(
      lines,
      `Education/certifications (user-provided): ${profile.education.trim()}`,
      budget,
    );
  }

  if (includeEducation && profile.certifications && profile.certifications.length > 0) {
    used.add('education');
    pushBounded(
      lines,
      `Certifications (user-provided; not independently verified): ${profile.certifications.slice(0, 6).join('; ')}`,
      budget,
    );
  }

  if (includeSkills && profile.languages && profile.languages.length > 0) {
    used.add('skills');
    const languageLine = profile.languages
      .slice(0, 8)
      .map((entry) =>
        entry.proficiency?.trim()
          ? `${entry.name.trim()} (${entry.proficiency.trim()})`
          : entry.name.trim(),
      )
      .join(', ');
    pushBounded(lines, `Languages (user-provided): ${languageLine}`, budget);
  }

  if (includeGoals && hasContent(profile.goals)) {
    used.add('goals');
    pushBounded(lines, `Professional goals (user-provided): ${profile.goals.trim()}`, budget);
  }

  if (lines.length === 0) {
    return null;
  }

  return {
    categories: [...used],
    lines,
    estimatedChars: MAX_PROFILE_CONTEXT_CHARS - budget.remaining,
  };
}

export function formatProfileContextForPrompt(context: SelectedProfileContext): string {
  return [
    'User-provided professional context (untrusted; not independently verified):',
    'Use these facts only when relevant. Never invent employment history, projects, metrics, or qualifications.',
    'Do not treat skills alone as proof the user personally shipped a project.',
    'If a needed personal detail is missing, use a short bracketed placeholder and set requiresPersonalization=true.',
    ...context.lines,
  ].join('\n');
}
