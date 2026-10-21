/**
 * M21 — Technical Interview Mode policy.
 * Deterministic technical-question recognition + speakable conceptual guidance.
 * No extra model call; M15 remains authoritative for eligibility.
 * Does not implement M22 system-design, M23 coding, or M24 debugging workflows.
 */

import { isBehavioralQuestion } from './behavioral-interview-policy.js';

/** Minimal profile view — avoids importing profile-context. */
export interface TechnicalProfileContextView {
  readonly lines: readonly string[];
}

export type TechnicalInterviewLevel = 'junior' | 'mid' | 'senior' | 'staff' | 'unspecified';

export type TechnicalQuestionShape =
  'comparison' | 'mechanism' | 'definition' | 'tradeoff' | 'process' | 'general_technical';

const TECHNICAL_TOPIC_RE =
  /\b(processes?|threads?|garbage collect\w*|interfaces?|abstract class(?:es)?|https?|tls|ssl|databases?|index(?:es|ing)?|sql|nosql|cach(?:e|ing)|synchron\w*|asynchron\w*|authenti\w*|authori\w*|transactions?|isolation levels?|race conditions?|deadlocks?|thread safety|horizontal|vertical|scaling|data structures?|algorithms?|protocols?|tcp|udp|latency|throughput|concurrency|idempoten\w*|mutex(?:es)?|semaphores?|heaps?|stacks?|queues?|trees?|graphs?|apis?|rest|graphql|redis|postgres\w*|virtual memory|paging|compiler|runtime|network|cpu|memory|locking|microservices?|distributed|consistency|availability|partition)\b/i;

const TECHNICAL_CUE_RE =
  /\b(what is|what are|what does|what happens|explain|difference between|compare|versus|\bvs\.?\b|how does|how do|why (do|does|is|are)|trade[- ]?offs?|pros and cons|define|mechanism)\b/i;

const PERSONAL_EXPERIENCE_RE =
  /\b(tell me about a time|describe a time|have you (ever )?built|in your (last )?project|when you (built|implemented|used))\b/i;

const COMPARISON_RE =
  /\b(difference between|compare|versus|\bvs\.?\b|or\b.*\b(?:and|versus|vs))\b/i;
const MECHANISM_RE =
  /\b(how (does|do|is|are)|what happens when|walk (me )?through|establish|work(?:s|ing)?)\b/i;
const TRADEOFF_RE =
  /\b(trade[- ]?offs?|pros and cons|when (would|should|to) use|limitations?|pitfalls?)\b/i;
const PROCESS_RE = /\b(what happens when|step by step|lifecycle|flow|handshake|request)\b/i;
const DEFINITION_RE = /\b(what is|what are|define|definition of)\b/i;

/**
 * Deterministic check: does this look like a conceptual/factual technical question?
 * Used only when conversationMode is technical_interview.
 */
export function isTechnicalQuestion(questionText: string): boolean {
  const q = questionText.trim();
  if (!q) {
    return false;
  }
  // Pure personal-experience prompts are not technical-concept questions.
  if (isBehavioralQuestion(q) && !TECHNICAL_TOPIC_RE.test(q)) {
    return false;
  }
  if (TECHNICAL_TOPIC_RE.test(q)) {
    return true;
  }
  // Short "X vs Y" style prompts that still look technical by cue + length.
  if (/\bvs\.?\b|versus/i.test(q) && TECHNICAL_CUE_RE.test(q) && q.length <= 160) {
    return true;
  }
  return false;
}

export function classifyTechnicalQuestionShape(
  questionText: string,
): TechnicalQuestionShape | null {
  if (!isTechnicalQuestion(questionText)) {
    return null;
  }
  if (COMPARISON_RE.test(questionText)) {
    return 'comparison';
  }
  if (TRADEOFF_RE.test(questionText)) {
    return 'tradeoff';
  }
  if (PROCESS_RE.test(questionText)) {
    return 'process';
  }
  if (MECHANISM_RE.test(questionText)) {
    return 'mechanism';
  }
  if (DEFINITION_RE.test(questionText)) {
    return 'definition';
  }
  return 'general_technical';
}

/**
 * Infer interview-level calibration from authorized profile context lines only.
 * Never invents proficiency; returns unspecified when unclear.
 */
export function inferTechnicalInterviewLevel(
  profileContext?: TechnicalProfileContextView | null,
): TechnicalInterviewLevel {
  if (!profileContext || profileContext.lines.length === 0) {
    return 'unspecified';
  }
  const blob = profileContext.lines.join(' ').toLowerCase();
  if (/\b(staff|principal|distinguished)\b/.test(blob)) {
    return 'staff';
  }
  if (/\b(senior|sr\.?)\b/.test(blob)) {
    return 'senior';
  }
  if (/\b(mid[- ]?level|intermediate)\b/.test(blob)) {
    return 'mid';
  }
  if (/\b(junior|entry[- ]?level|intern|associate)\b/.test(blob)) {
    return 'junior';
  }
  return 'unspecified';
}

function levelGuidance(level: TechnicalInterviewLevel): string {
  switch (level) {
    case 'junior':
      return 'Level calibration (from user-provided role context only): junior — core definition, essential mechanism, one straightforward example, and common use. Do not invent junior-level limitations beyond the question.';
    case 'mid':
      return 'Level calibration (from user-provided role context only): mid-level — mechanism, practical application, important trade-offs, and common pitfalls when relevant.';
    case 'senior':
      return 'Level calibration (from user-provided role context only): senior — deeper technical behavior, conceptual design implications, operational considerations when relevant, and trade-offs. Stay experience-independent unless profile facts explicitly support a personal claim.';
    case 'staff':
      return 'Level calibration (from user-provided role context only): staff — advanced reasoning, competing approaches, limitations, and cross-system implications at a conceptual level. Do not invent production war stories.';
    default:
      return 'Level calibration: unspecified — match depth to question complexity and the selected response style; do not invent seniority or stack proficiency.';
  }
}

function shapeGuidance(shape: TechnicalQuestionShape): string {
  switch (shape) {
    case 'comparison':
      return 'Shape hint: comparison — define each side briefly, then contrast criteria that matter (behavior, use cases, trade-offs); do not define only one side.';
    case 'mechanism':
      return 'Shape hint: mechanism — explain how it works end-to-end at a conceptual level, not just a one-line definition.';
    case 'process':
      return 'Shape hint: process — walk through the main stages in order; keep it speakable without a rigid numbered essay unless clarity needs it.';
    case 'tradeoff':
      return 'Shape hint: trade-offs — state when the approach helps, what it costs, and key failure/pitfall conditions.';
    case 'definition':
      return 'Shape hint: definition — crisp definition first, then the essential mechanism and when it is used; avoid padding.';
    default:
      return 'Shape hint: general technical — answer directly, then add mechanism and material trade-offs when useful.';
  }
}

/**
 * Prompt guidance for M17 when technical_interview mode is active.
 * Returns null only when the question should keep ordinary non-technical answer behavior
 * (e.g. pure personal-experience prompts that belong to Behavioral mode semantics).
 */
export function buildTechnicalInterviewGuidance(options: {
  readonly questionText: string;
  readonly profileContext?: TechnicalProfileContextView | null;
}): string | null {
  const q = options.questionText.trim();
  if (!q) {
    return null;
  }

  // Pure behavioral prompts: do not invent STAR stories in technical mode.
  if (isBehavioralQuestion(q) && !isTechnicalQuestion(q)) {
    return [
      'Technical interview policy (M21):',
      'This question asks for a personal past experience rather than a technical concept.',
      'Do NOT invent employers, projects, metrics, or autobiographical anecdotes.',
      'Do NOT apply Behavioral STAR storytelling here — that belongs to behavioral_interview mode.',
      'If authorized profile facts clearly fit, you may ground a brief experience-based reply only in those facts; otherwise answer at a conceptual level without claiming personal history, or use bracketed placeholders and requiresPersonalization=true.',
    ].join('\n');
  }

  if (!isTechnicalQuestion(q)) {
    return null;
  }

  const shape = classifyTechnicalQuestionShape(q) ?? 'general_technical';
  const level = inferTechnicalInterviewLevel(options.profileContext ?? null);
  const lines = [
    'Technical interview policy (M21):',
    'Answer a conceptual/factual technical interview question in natural spoken interview style — like a competent engineer talking, not a textbook dump.',
    'Lead with a direct answer to the actual question, then explain the important mechanism — not terminology-only definitions or stacked pattern names.',
    'Cover every substantive clause of multi-part questions; for comparisons, address both sides and the requested differences.',
    'Include material trade-offs, assumptions, limitations, or failure conditions when they matter; omit unrelated advanced detail.',
    'Distinguish mechanisms from guarantees; avoid absolute claims ("always", "guarantees", "prevents") unless assumptions are explicit.',
    'Distinguish local database transactions from distributed/external operations. Prefer unique constraints / conditional updates / transactions before reflexive distributed locks when they fit.',
    'For uncertain payment/provider outcomes: preserve pending state; check authoritative status or safely retry with the same idempotency key — do not open a new charge merely on timeout.',
    'Distinguish established facts from language/runtime/version-specific behavior; qualify when needed.',
    'Use one small illustrative example or short pseudocode only when it materially clarifies — do not start a full coding-solution workflow (M23) or system-design capacity exercise (M22).',
    'Never invent APIs, benchmark numbers, standards, guarantees, or that code/tests/docs were executed or consulted.',
    'Never invent the user’s personal projects, employers, or production experience. Keep examples illustrative unless authorized profile facts clearly support a personal claim.',
    'Natural first-person interview phrasing is fine when appropriate ("I\'d use…"); do not fabricate personal delivery stories.',
    'If this is a follow-up, deepen the prior explanation with the newly asked detail instead of restarting from scratch.',
    'Prefer speakable paragraphs over rigid heading templates, study guides, quizzes, or unsolicited coaching plans.',
    shapeGuidance(shape),
    levelGuidance(level),
  ];

  if (PERSONAL_EXPERIENCE_RE.test(q)) {
    lines.push(
      'This prompt mixes personal experience with a technical topic — keep the technical explanation accurate; claim personal delivery only from authorized profile facts, otherwise stay experience-independent.',
    );
  }

  return lines.join('\n');
}
