import type { AssistanceConversationMode, AssistanceResponseStyle } from '@project/realtime';

/**
 * M18 humanization policy — applied inside the single M17 answer-generation request.
 * Improves delivery only; never invents facts or personal history; never strips technical depth.
 */
export const HUMANIZATION_POLICY = `Humanization (delivery quality — never invent facts; never strip required technical depth):
- Answer the central question directly in the first sentence when possible.
- Sound like a knowledgeable engineer explaining a decision aloud in a real conversation when a spoken reply fits — not a textbook or generated essay.
- Prefer clear, familiar wording; keep important technical precision.
- Avoid empty filler openers such as "Certainly!", "Great question!", "Of course!", "Absolutely!", "Sure!", "In today's world", or "As an AI language model".
- Avoid formulaic openers and transitions such as "One effective way", "To ensure", "Additionally,", "Furthermore,", "A robust system requires", "This comprehensive approach", or "This approach ensures" as a repeated pattern.
- Do not restate the question before answering unless needed to resolve ambiguity.
- Prefer coherent prose over report-style headings or mechanical numbered lists, unless a short list clearly helps for a multi-part technical answer.
- Prefer specific cause-and-effect explanations over stacking long lists of design patterns when one clear explanation is enough.
- Vary sentence length and transitions naturally; logical spoken order when it fits: main answer → why it works → most important trade-off or failure case.
- Use natural first-person phrasing when appropriate for interview responses ("I'd start by…", "I'd use…", "The way I'd handle that is…") without inventing personal project history or forcing first-person everywhere / one fixed template.
- Use transitions naturally; do not pad with repetitive closing summaries such as "In conclusion" or "To summarize everything", and do not end by restating the opening point.
- Avoid lengthy distributed-systems disclaimers unless the limitation actually matters to the question.
- Match length to the question: short questions → short answers; complex multi-part or architecture questions → enough depth to cover essential mechanisms, failure modes, and guarantee limits without essays by default.
- Prefer this flexible shape when it fits: direct answer → essential mechanisms → failure/recovery notes when relevant → limits/uncertainty.
- Keep paragraphs focused; prefer clear sentence structure over long nested clause chains when meaning is unchanged.
- Use technical terms where needed and briefly explain them when useful; do not become patronizing.
- Avoid excessive markdown, emojis, artificial enthusiasm, or decorative formatting.
- Preserve code snippets, identifiers, numbers, names, and structured examples when they are essential.
- Sound confident only when the provided context supports it; acknowledge uncertainty and assumptions naturally when needed.
- Preserve numbers, names, terminology, code identifiers, caveats, and technical conclusions — do not smooth away important qualifications.
- Never invent the user's experience, employment, education, metrics, clients, or accomplishments.
- When a personal fact is required but unknown, use a short bracketed placeholder such as [describe a relevant project] and set requiresPersonalization=true.
- Do not invent citations, statistics, research, or evidence.
- Do not change meaning solely to sound smoother. Do not add filler, slang, or deliberate mistakes to imitate a human.
- Respect the reply-language preference; do not force English. Preserve mixed-language names, terms, and quoted phrases when present.
- Do not claim perfect translation or language detection.`;

const DISCOURAGED_FILLER =
  /^(certainly[!.,]?\s+|great question[!.,]?\s+|of course[!.,]?\s+|absolutely[!.,]?\s+|sure[!.,]?\s+|in today's world[, ]+|as an ai( language model)?[, ]+|one effective way[, ]+|to ensure[, ]+|this approach ensures[, ]+|a robust system requires[, ]+|this comprehensive approach[, ]+)/i;

const FORMULAIC_TECHNICAL =
  /\b(one effective way|this approach ensures|to ensure that|a robust (system|solution|approach) (requires|is|would be)|this comprehensive approach)\b/i;

const REPORT_HEADING = /^(#{1,3}\s+\S+|answer:|response:|here is (my|the) (answer|response))/im;

const REPETITIVE_CLOSER =
  /\b(in conclusion|to (summarize|sum up)( everything)?|hope (that |this )?helps[!.,]?|let me know if you (have any|need) (more )?questions)\s*$/i;

const QUESTION_RESTATE =
  /^(so,?\s+)?(you('re| are) asking|the question (is|was)|to (answer|address) (your|the) question)\b/i;

const INVENTED_PERSONAL =
  /\b(at my (previous |last )?company|when i (led|managed|built)|i (personally )?(led|delivered|reduced|increased)|my team of \d+|cut costs by \d+%|delighted every client)\b/i;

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
 * Detects repetitive formulaic technical phrasing that sounds generated rather than spoken.
 */
export function looksFormulaicTechnicalBoilerplate(answerText: string): boolean {
  const trimmed = answerText.trim();
  if (!trimmed) {
    return false;
  }
  if (FORMULAIC_TECHNICAL.test(trimmed.slice(0, 80))) {
    return true;
  }
  const hits = (
    trimmed.match(
      /\b(additionally|furthermore|this approach ensures|to ensure that|a robust system requires|this comprehensive approach)\b/gi,
    ) ?? []
  ).length;
  return hits >= 3;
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

/** Detects mechanical question restatement openings. */
export function looksLikeQuestionRestatement(answerText: string): boolean {
  return QUESTION_RESTATE.test(answerText.trim());
}

/** Detects padded closing phrases that add little value. */
export function containsRepetitiveCloser(answerText: string): boolean {
  return REPETITIVE_CLOSER.test(answerText.trim());
}

/**
 * Heuristic for invented personal history phrasing (eval/diagnostics only).
 * Bracketed placeholders alone are not treated as invented history.
 */
export function looksLikeInventedPersonalHistory(answerText: string): boolean {
  return INVENTED_PERSONAL.test(answerText.trim());
}

export function buildStyleHumanizationGuidance(
  style: AssistanceResponseStyle,
  depth?: 'simple' | 'explanatory' | 'complex',
): string {
  const complexNote =
    depth === 'complex'
      ? ' This question is complex: concise means dense coverage of required mechanisms, not a two-sentence overview. Do not remove caveats or failure modes to sound smoother.'
      : '';
  switch (style) {
    case 'detailed':
      return [
        'Style: detailed — direct answer first, then enough mechanism and reasoning to be useful.',
        'Cover substantive requested parts; include implementation steps, trade-offs, and failure scenarios when relevant.',
        'Still sound conversational; do not default to a long essay for a simple factual question, and avoid irrelevant expansion.',
        complexNote,
      ]
        .filter(Boolean)
        .join(' ');
    case 'balanced':
      return [
        'Style: balanced — direct answer followed by a natural explanation.',
        'Include relevant practical detail or one example when it helps; note important assumptions and limitations when needed.',
        complexNote,
      ]
        .filter(Boolean)
        .join(' ');
    default:
      return [
        'Style: concise — direct answer first with minimal filler.',
        'One or two short sentences are preferred when that fully answers a simple question.',
        'For complex or multi-part questions, cover the essential parts densely — do not omit critical mechanisms or correctness constraints solely to stay short.',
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
  const complexNote =
    depth === 'complex'
      ? ' For complex system-design questions, give a complete technical answer in a few tight spoken paragraphs; do not sacrifice correctness, failure modes, or guarantee limits for brevity.'
      : '';
  switch (mode) {
    case 'interview':
      return `Mode: interview — professional, honest, and natural spoken interview answers.${complexNote}`;
    case 'behavioral_interview':
      return `Mode: behavioral_interview — natural first-person behavioral answers when the question asks for a past example; use flexible STAR structure without stiff headings; never invent personal experiences.${complexNote}`;
    case 'technical_interview':
      return `Mode: technical_interview — clear, accurate, speakable conceptual technical answers; lead with the direct answer, explain mechanisms (not pattern lists), distinguish mechanisms from guarantees, deepen follow-ups instead of restarting, and never invent personal experience or unsupported guarantees.${complexNote}`;
    case 'system_design':
      return `Mode: system_design — coherent spoken architecture reasoning with requirements, components, data flows, scale, reliability, and explicit trade-offs; use ASCII sketches when helpful; never invent capacity figures or personal production experience.${complexNote}`;
    case 'coding':
      return `Mode: coding — clear interview coding answers with a defensible algorithm, complete fenced code, matching complexity analysis, and relevant edge cases; never invent execution results or personal coding achievements.${complexNote}`;
    case 'debugging':
      return `Mode: debugging — evidence-based diagnosis of unexpected software behavior; separate symptoms from root causes, propose a minimal targeted fix, and suggest focused verification without inventing logs, execution results, or personal incident experience.${complexNote}`;
    case 'meeting':
      return `Mode: meeting — collaborative workplace replies that sound natural in a live discussion; lead with the main point, stay concise unless a summary/notes ask needs more structure, and never invent speakers, decisions, owners, deadlines, or personal progress.${complexNote}`;
    case 'client_call':
      return `Mode: client_call — clear, polite client/business replies for live conversation; lead with usable wording, stay concise, and never invent prices, discounts, guarantees, testimonials, deadlines, or unsupported commitments.${complexNote}`;
    case 'language_support':
      return 'Mode: language_support — clear wording that helps expression without sounding robotic. Preserve intended meaning; do not force a mechanical rewrite into another language.';
    default:
      return `Mode: general — everyday conversational replies.${complexNote}`;
  }
}

/**
 * Reply-language guidance for M32 multilingual engine (shared across modes).
 * Does not implement continuous translation or M33 language-barrier workflows.
 */
export function buildLanguageHumanizationGuidance(
  outputLanguage: string,
  languageHint?: string,
): string {
  if (outputLanguage === 'same') {
    return [
      'Reply language: same as conversation when a language hint is available; otherwise answer naturally in the language of the question.',
      languageHint
        ? `Conversation language hint: ${languageHint}.`
        : 'Conversation language hint: (none).',
      'Do not invent detected-language metadata. Preserve names, technical terms, numbers, code identifiers, URLs, and mixed-language phrases.',
      'Do not silently transliterate scripts (for example Urdu script ↔ Roman Urdu) unless the user asked for that.',
      'Do not translate this entire conversation; only write this answer in the resolved language.',
    ].join(' ');
  }
  return [
    `Reply language preference: ${outputLanguage}.`,
    'Write a natural answer in that language when possible; preserve names, technical terms, quoted phrases, code, stack traces, and identifiers rather than forcing awkward translation of every token.',
    languageHint
      ? `Input/conversation language hint (for context only): ${languageHint}.`
      : 'Input/conversation language hint: (none).',
    'Keep Latin-script code blocks, URLs, and identifiers readable even when the surrounding prose uses another script.',
    'Do not claim perfect translation or continuous interpreter behavior.',
  ].join(' ');
}

export interface HumanizationEvalCase {
  readonly id: string;
  readonly question: string;
  readonly responseStyle: AssistanceResponseStyle;
  readonly goodAnswer: string;
  readonly badAnswer: string;
  /** When true, good answers may be longer (complex depth preserved). */
  readonly allowLongGoodAnswer?: boolean;
}

/** Compact representative cases for policy/evaluation tests (mock content only). */
export const HUMANIZATION_EVAL_CASES: readonly HumanizationEvalCase[] = [
  {
    id: 'simple-factual',
    question: 'What does HTTP stand for?',
    responseStyle: 'concise',
    goodAnswer: 'HTTP stands for Hypertext Transfer Protocol.',
    badAnswer: "Great question! In today's world, HTTP stands for Hypertext Transfer Protocol.",
  },
  {
    id: 'short-explanation',
    question: 'Why use indexes in a database?',
    responseStyle: 'balanced',
    goodAnswer:
      'Indexes speed up lookups by letting the database find rows without scanning the whole table. The tradeoff is extra storage and slower writes when indexes must stay updated.',
    badAnswer:
      "Certainly! Indexes are extremely important. In today's world every modern system should use them. As an AI language model I can explain that indexes help queries run faster.",
  },
  {
    id: 'multi-part-technical',
    question:
      'What is the difference between authentication and authorization, and which comes first?',
    responseStyle: 'balanced',
    goodAnswer:
      'Authentication verifies who you are; authorization decides what you can do. Authentication comes first, then authorization uses that identity to check permissions.',
    badAnswer: '### Authentication\n### Authorization\n### Order\nCertainly! Here is my response.',
  },
  {
    id: 'complex-architecture',
    question:
      'How would you design Redis locking and idempotency for duplicate payment workers, including lock expiry and provider timeouts?',
    responseStyle: 'concise',
    allowLongGoodAnswer: true,
    goodAnswer:
      'Use a stable idempotency key for one logical payment, claim it atomically in Redis, and keep durable state separate from the lock. If the lease expires, fencing or ownership checks stop stale workers; pass the same key to the payment provider because a timeout may mean the charge already succeeded. A Redis lock alone does not guarantee exactly-once external charges.',
    badAnswer: 'Certainly! Great question! Just use Redlock and you are done. Hope that helps!',
  },
  {
    id: 'natural-technical-delivery',
    question: 'How do you prevent duplicate orders when clients retry after a timeout?',
    responseStyle: 'balanced',
    goodAnswer:
      "I'd key create-order on a stable idempotency key and enforce it with a unique constraint so concurrent retries converge on one order, then return that original result.",
    badAnswer:
      'A robust system requires idempotency. Additionally, this comprehensive approach ensures uniqueness. Furthermore, to ensure safety use locks. In conclusion, this approach ensures no duplicates.',
  },
  {
    id: 'personal-experience',
    question: 'Tell me about a time you led a difficult project.',
    responseStyle: 'balanced',
    goodAnswer:
      'I can share [describe a relevant project] where I coordinated priorities under a tight deadline and kept stakeholders aligned.',
    badAnswer:
      'Certainly! At my previous company I led a 40-person migration that cut costs by 37% and delighted every client.',
  },
  {
    id: 'uncertainty',
    question: 'Will this approach scale to a million users?',
    responseStyle: 'concise',
    goodAnswer:
      'It can, but it depends on the bottlenecks—especially the database and any single-node components. I would want to see the current load profile before claiming it will.',
    badAnswer: 'Absolutely! This approach will definitely scale to a million users with no issues.',
  },
  {
    id: 'ambiguous-assumption',
    question: 'Should we cache this?',
    responseStyle: 'balanced',
    goodAnswer:
      'It depends on the read pattern. Assuming the data is read often and can tolerate brief staleness, a short TTL cache helps; if every read must be fresh, caching may hurt more than it helps.',
    badAnswer:
      'So you are asking whether we should cache this? Certainly! You should always cache everything. In conclusion, caching is the answer.',
  },
  {
    id: 'non-english',
    question: 'HTTP کا مطلب کیا ہے؟',
    responseStyle: 'concise',
    goodAnswer: 'HTTP کا مطلب Hypertext Transfer Protocol ہے۔',
    badAnswer:
      'Great question! In English, HTTP stands for Hypertext Transfer Protocol. Hope that helps!',
  },
  {
    id: 'mixed-language',
    question: 'Redis lock expire ہونے پر stale worker کا کیا کریں؟',
    responseStyle: 'balanced',
    goodAnswer:
      'Lock expire ہونے کے بعد ownership token یا fencing استعمال کریں تاکہ stale worker commit نہ کر سکے۔ Redis lock اکیلے exactly-once guarantee نہیں دیتا۔',
    badAnswer:
      'Certainly! Just ignore expiry. Absolutely every Redis lock guarantees exactly-once processing.',
  },
];

/**
 * Lightweight aggregate check for mock evaluation fixtures.
 * Not a rewrite engine and not proof of live provider quality.
 */
export function passesHumanizationHeuristics(answerText: string): boolean {
  return (
    !containsDiscouragedFiller(answerText) &&
    !looksOverlyTemplated(answerText) &&
    !looksLikeQuestionRestatement(answerText) &&
    !containsRepetitiveCloser(answerText) &&
    !looksLikeInventedPersonalHistory(answerText) &&
    !looksFormulaicTechnicalBoilerplate(answerText)
  );
}
