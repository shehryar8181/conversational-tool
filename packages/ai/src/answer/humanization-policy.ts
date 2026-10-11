import type { AssistanceConversationMode, AssistanceResponseStyle } from '@project/realtime';

/**
 * M18 humanization policy — applied inside the single M17 answer-generation request.
 * Improves delivery only; never invents facts or personal history.
 */
export const HUMANIZATION_POLICY = `Humanization (delivery quality — never invent facts):
- Answer the central question directly in the first sentence when possible.
- Sound like natural conversational speech the user could say aloud when a spoken reply fits.
- Prefer clear, familiar wording; keep important technical precision.
- Avoid empty filler openers such as "Certainly!", "Great question!", "Of course!", "Absolutely!", "In today's world", or "As an AI language model".
- Do not restate the question before answering unless needed to resolve ambiguity.
- Prefer coherent prose over report-style headings or mechanical numbered lists, unless a short list clearly helps for a multi-part technical answer.
- Use transitions naturally; do not pad with repetitive conclusions.
- Match length to the question: short questions → short answers; complex multi-part or architecture questions → enough depth to cover essential mechanisms, failure modes, and guarantee limits without essays by default.
- Prefer this flexible shape when it fits: direct answer → essential mechanisms → failure/recovery notes when relevant → limits/uncertainty.
- Sound confident only when the provided context supports it; acknowledge uncertainty naturally when needed.
- Preserve numbers, names, terminology, code identifiers, caveats, and technical conclusions.
- Never invent the user's experience, employment, education, metrics, clients, or accomplishments.
- When a personal fact is required but unknown, use a short bracketed placeholder and set requiresPersonalization=true.
- Do not change meaning solely to sound smoother.`;

const DISCOURAGED_FILLER =
  /^(certainly[!.,]?\s+|great question[!.,]?\s+|of course[!.,]?\s+|absolutely[!.,]?\s+|sure[!.,]?\s+|in today's world[, ]+|as an ai( language model)?[, ]+)/i;

const REPORT_HEADING = /^(#{1,3}\s+\S+|answer:|response:|here is (my|the) (answer|response))/im;

/**
 * Lightweight heuristic for tests and diagnostics — not a rewrite engine.
 * Detects common empty filler openings discouraged by the humanization policy.
 */
export function containsDiscouragedFiller(answerText: string): boolean {
  const trimmed = answerText.trim();
  if (!trimmed) {
    return false;
  }
  return DISCOURAGED_FILLER.test(trimmed);
}

/**
 * Detects rigid report-style openings that usually sound unnatural when spoken aloud.
 */
export function looksOverlyTemplated(answerText: string): boolean {
  const trimmed = answerText.trim();
  if (!trimmed) {
    return false;
  }
  if (REPORT_HEADING.test(trimmed)) {
    return true;
  }
  // Multiple markdown headings in a short answer.
  const headingCount = (trimmed.match(/^#{1,3}\s+/gm) ?? []).length;
  return headingCount >= 2 && trimmed.length < 600;
}

export function buildStyleHumanizationGuidance(
  style: AssistanceResponseStyle,
  depth?: 'simple' | 'explanatory' | 'complex',
): string {
  const complexNote =
    depth === 'complex'
      ? ' This question is complex: concise means dense coverage of required mechanisms, not a two-sentence overview.'
      : '';
  switch (style) {
    case 'detailed':
      return [
        'Style: detailed — provide useful depth when it materially helps, without padding or repeated conclusions.',
        'Still sound conversational; do not default to a long essay for a simple factual question.',
        complexNote,
      ]
        .filter(Boolean)
        .join(' ');
    case 'balanced':
      return [
        'Style: balanced — natural conversational length with enough context to answer well.',
        'Include a brief explanation or example only when it improves understanding.',
        complexNote,
      ]
        .filter(Boolean)
        .join(' ');
    default:
      return [
        'Style: concise — answer directly with minimal unnecessary detail.',
        'One or two short sentences are preferred when that fully answers a simple question.',
        'For complex or multi-part questions, cover the essential parts densely — do not omit critical mechanisms solely to stay short.',
        complexNote,
      ]
        .filter(Boolean)
        .join(' ');
  }
}

export function buildModeHumanizationGuidance(
  mode: AssistanceConversationMode,
  depth?: 'simple' | 'explanatory' | 'complex',
): string {
  const complexInterview =
    depth === 'complex'
      ? ' For complex system-design questions, give a complete technical answer in a few tight spoken paragraphs; do not sacrifice correctness, failure modes, or guarantee limits for brevity.'
      : '';
  switch (mode) {
    case 'interview':
      return `Mode: interview — professional, honest, and natural spoken interview answers.${complexInterview}`;
    case 'meeting':
      return `Mode: meeting — collaborative workplace replies that sound natural in discussion.${complexInterview}`;
    case 'client_call':
      return 'Mode: client_call — clear, polite business replies without stiff corporate filler.';
    case 'language_support':
      return 'Mode: language_support — clear wording that helps expression without sounding robotic.';
    default:
      return `Mode: general — everyday conversational replies.${complexInterview}`;
  }
}

/** Compact representative cases for policy/evaluation tests (mock content only). */
export const HUMANIZATION_EVAL_CASES = [
  {
    id: 'simple-factual',
    question: 'What does HTTP stand for?',
    responseStyle: 'concise' as const,
    goodAnswer: 'HTTP stands for Hypertext Transfer Protocol.',
    badAnswer: "Great question! In today's world, HTTP stands for Hypertext Transfer Protocol.",
  },
  {
    id: 'short-explanation',
    question: 'Why use indexes in a database?',
    responseStyle: 'balanced' as const,
    goodAnswer:
      'Indexes speed up lookups by letting the database find rows without scanning the whole table. The tradeoff is extra storage and slower writes when indexes must stay updated.',
    badAnswer:
      "Certainly! Indexes are extremely important. In today's world every modern system should use them. As an AI language model I can explain that indexes help queries run faster.",
  },
  {
    id: 'multi-part-technical',
    question:
      'What is the difference between authentication and authorization, and which comes first?',
    responseStyle: 'balanced' as const,
    goodAnswer:
      'Authentication verifies who you are; authorization decides what you can do. Authentication comes first, then authorization uses that identity to check permissions.',
    badAnswer: '### Authentication\n### Authorization\n### Order\nCertainly! Here is my response.',
  },
  {
    id: 'personal-experience',
    question: 'Tell me about a time you led a difficult project.',
    responseStyle: 'balanced' as const,
    goodAnswer:
      'I can share [describe a relevant project] where I coordinated priorities under a tight deadline and kept stakeholders aligned.',
    badAnswer:
      'Certainly! At my previous company I led a 40-person migration that cut costs by 37% and delighted every client.',
  },
  {
    id: 'uncertainty',
    question: 'Will this approach scale to a million users?',
    responseStyle: 'concise' as const,
    goodAnswer:
      'It can, but it depends on the bottlenecks—especially the database and any single-node components. I would want to see the current load profile before claiming it will.',
    badAnswer: 'Absolutely! This approach will definitely scale to a million users with no issues.',
  },
] as const;
