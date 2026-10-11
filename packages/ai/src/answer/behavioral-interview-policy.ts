/**
 * M20 — Behavioral Interview Mode policy.
 * Deterministic question recognition + STAR-oriented answer guidance.
 * No extra model call; M15 remains authoritative for eligibility.
 */

/** Minimal profile view — avoids importing profile-context (circular with M19 selection). */
export interface BehavioralProfileContextView {
  readonly lines: readonly string[];
}

export type BehavioralQuestionCategory =
  | 'conflict_collaboration'
  | 'leadership_ownership'
  | 'failure_mistake'
  | 'problem_solving'
  | 'prioritization'
  | 'adaptability'
  | 'feedback_growth'
  | 'initiative'
  | 'communication'
  | 'achievement_impact'
  | 'pressure'
  | 'learning'
  | 'general_behavioral';

/** Strong behavioral-example cues (not exclusive). */
const BEHAVIORAL_PHRASE_RE =
  /\b(tell me about a time|describe a time|give me an example|give an example|walk me through a time|share an example|talk about a time|can you recall a time|have you ever|when have you|situation where you|example of (how|when) you)\b/i;

const BEHAVIORAL_TOPIC_RE =
  /\b(difficult (situation|colleague|stakeholder|feedback)|disagreed?|conflict|mistake|failed?|ownership|took (ownership|initiative)|competing priorit|prioriti[sz]e|challenging project|difficult feedback|under pressure|tight deadline|handled (a |the )?(conflict|disagreement|setback)|learned from|would you (do|change) differently|cross[- ]functional|stakeholder)\b/i;

const NON_BEHAVIORAL_FACTUAL_RE =
  /\b(what is|what are|what does|define|explain (how|why|what)|how does|difference between|capital of|syntax|compile|algorithm complexity|big[- ]?o)\b/i;

const CATEGORY_RULES: readonly {
  readonly category: BehavioralQuestionCategory;
  readonly pattern: RegExp;
}[] = [
  {
    category: 'conflict_collaboration',
    pattern: /\b(conflict|disagreed?|disagreement|teammate|colleague|collaborat|stakeholder)\b/i,
  },
  {
    category: 'leadership_ownership',
    pattern: /\b(led|lead|leadership|ownership|owned|took ownership|managed a team)\b/i,
  },
  {
    category: 'failure_mistake',
    pattern: /\b(mistake|failed?|failure|went wrong|setback|wrong)\b/i,
  },
  {
    category: 'problem_solving',
    pattern: /\b(problem|decision|solved|troubleshoot|root cause|diagnos)\b/i,
  },
  {
    category: 'prioritization',
    pattern: /\b(priorit|competing|deadline|time management|juggl)\b/i,
  },
  {
    category: 'adaptability',
    pattern: /\b(adapt|change|ambiguity|pivot|unexpected)\b/i,
  },
  {
    category: 'feedback_growth',
    pattern: /\b(feedback|criticism|coach|mentor|grew|growth)\b/i,
  },
  {
    category: 'initiative',
    pattern: /\b(initiative|proactive|process improvement|volunteered)\b/i,
  },
  {
    category: 'communication',
    pattern: /\b(communicat|present|explain to|stakeholder management)\b/i,
  },
  {
    category: 'achievement_impact',
    pattern: /\b(proud|accomplish|impact|achievement|success|delivered)\b/i,
  },
  {
    category: 'pressure',
    pattern: /\b(pressure|stress|crisis|urgent|tight deadline)\b/i,
  },
  {
    category: 'learning',
    pattern: /\b(learned|lesson|would (you )?do differently|retrospect)\b/i,
  },
];

/**
 * Deterministic check: does this question ask for a personal behavioral example?
 * Used only when conversationMode is behavioral_interview.
 */
export function isBehavioralQuestion(questionText: string): boolean {
  const q = questionText.trim();
  if (!q) {
    return false;
  }
  if (BEHAVIORAL_PHRASE_RE.test(q)) {
    return true;
  }
  if (BEHAVIORAL_TOPIC_RE.test(q) && !NON_BEHAVIORAL_FACTUAL_RE.test(q)) {
    // Topic alone is weaker — require a past-experience framing cue.
    return /\b(you|your|time|example|situation|instance|experience)\b/i.test(q);
  }
  return false;
}

export function classifyBehavioralCategory(
  questionText: string,
): BehavioralQuestionCategory | null {
  if (!isBehavioralQuestion(questionText)) {
    return null;
  }
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(questionText)) {
      return rule.category;
    }
  }
  return 'general_behavioral';
}

export function hasUsableBehavioralProfileFacts(
  profileContext: BehavioralProfileContextView | null | undefined,
): boolean {
  if (!profileContext || profileContext.lines.length === 0) {
    return false;
  }
  // Skills-only context is not enough to narrate a real behavioral example.
  const nonSkill = profileContext.lines.some(
    (line) =>
      !line.toLowerCase().startsWith('skills (user-provided') &&
      (line.includes('Project (user-provided)') ||
        line.includes('Achievement') ||
        line.includes('Professional summary') ||
        line.includes('Current role') ||
        line.includes('Education')),
  );
  return nonSkill;
}

/**
 * Prompt guidance for M17 when behavioral_interview mode is active.
 * Returns null when the question should keep general answer behavior.
 */
export function buildBehavioralInterviewGuidance(options: {
  readonly questionText: string;
  readonly profileContext?: BehavioralProfileContextView | null;
}): string | null {
  if (!isBehavioralQuestion(options.questionText)) {
    return null;
  }

  const category = classifyBehavioralCategory(options.questionText);
  const hasFacts = hasUsableBehavioralProfileFacts(options.profileContext ?? null);
  const lines = [
    'Behavioral interview policy (M20):',
    'This question asks for a personal past experience. Answer in natural first-person spoken interview style.',
    'Use a flexible STAR flow (Situation → Task → Action → Result) when facts support it — do not force four visible headings unless it helps clarity.',
    'Open directly; emphasize the speaker’s concrete actions when known; include outcome or lesson only when supported.',
    'Never invent employers, dates, metrics, team size, conflict details, project outcomes, or lessons.',
    'Do not treat a skills list as proof of a project or leadership experience.',
    'Keep examples hypothetical only when clearly framed as a template, never as autobiographical fact.',
  ];

  if (category) {
    lines.push(
      `Behavioral focus hint (not a claim about the user): ${category.replace(/_/g, ' ')}.`,
    );
  }

  if (hasFacts) {
    lines.push(
      'User-provided professional context is available — ground the example only in those facts that clearly fit this question.',
      'If a needed detail (specific conflict, metric, or result) is missing, use a short bracketed placeholder and set requiresPersonalization=true rather than inventing it.',
    );
  } else {
    lines.push(
      'Insufficient personal experience facts are available for a truthful first-person story.',
      'Do NOT invent a polished autobiographical anecdote.',
      'Provide a concise STAR-oriented spoken template with clearly marked placeholders such as [describe the actual challenge], [what you personally did], and [the actual result or lesson], and set requiresPersonalization=true.',
      'You may briefly note that filling those placeholders with real experience will make the answer interview-ready.',
    );
  }

  return lines.join('\n');
}
