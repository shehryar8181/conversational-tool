import type { AssistanceResponseStyle, AssistanceTriggerType } from '@project/realtime';

/** Heuristic answer-depth tier — no extra model call. */
export type AnswerDepthTier = 'simple' | 'explanatory' | 'complex';

const COMPLEX_HINT =
  /\b(architect|architecture|distributed|microservice|concurrency|idempoten|exactly.?once|at.?least.?once|trade-?offs?|scalability|consistency|consensus|failover|shard|replication|circuit.?breaker|backpressure|saga|eventual consistency|system design|design (a|an|the)|how would you (design|build|implement|scale)|compare .+ and|failure (mode|handling|recovery)|race condition|deadlock|throughput|availability|retry|retries|locking|lock|queue|kafka|redis|postgres|transaction|bullmq|fencing|outbox|horizontally scaled|worker(s)?)\b/i;

const EXPLANATORY_HINT =
  /\b(how (does|do|can|would|to)|why (does|do|is|are|would)|explain|walk me through|what happens if|implement|difference between|trade-?off)\b/i;

const MULTI_PART_HINT =
  /\b(and also|as well as|in addition|, and what\b|, including\b|first\b.+\bsecond\b|\b1\)|\b2\)|without (relying|using) only|beyond|not just)\b/i;

/**
 * Classify depth from the full question text (and optional trigger).
 * Uses M15 metadata when present; never invents a second classification model call.
 * Keyword/punctuation hints help but are not the sole signal — length and multi-part structure matter.
 */
export function classifyAnswerDepth(
  questionText: string,
  triggerType?: AssistanceTriggerType,
): AnswerDepthTier {
  const q = questionText.trim();
  if (!q) {
    return 'simple';
  }
  const words = q.split(/\s+/).filter(Boolean).length;
  const questionMarks = (q.match(/\?/g) ?? []).length;
  const multiPart = questionMarks >= 2 || MULTI_PART_HINT.test(q);
  const complexSignals = COMPLEX_HINT.test(q);

  if (
    complexSignals ||
    words >= 55 ||
    (words >= 35 && multiPart) ||
    (complexSignals && multiPart)
  ) {
    return 'complex';
  }
  if (
    EXPLANATORY_HINT.test(q) ||
    multiPart ||
    words >= 18 ||
    triggerType === 'clarification' ||
    triggerType === 'request'
  ) {
    return 'explanatory';
  }
  return 'simple';
}

/**
 * Lightweight multi-part extraction for prompt guidance — not a second model call.
 * Returns short clause summaries when the question clearly has multiple asks.
 */
export function extractSubstantiveParts(questionText: string): readonly string[] {
  const trimmed = questionText.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return [];
  }

  const byQuestion = trimmed
    .split(/(?<=\?)\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 12);

  if (byQuestion.length >= 2) {
    return byQuestion.slice(0, 6);
  }

  const byClause = trimmed
    .split(/\b(?:and also|as well as|, including|;|,\s+and what\b|\band how\b)/i)
    .map((part) => part.trim().replace(/^[,.\s]+/, ''))
    .filter((part) => part.split(/\s+/).length >= 5);

  if (byClause.length >= 2) {
    return byClause.slice(0, 6);
  }

  return [trimmed];
}

/**
 * Resolve a validated output-token budget within the configured ceiling.
 * Simple questions stay small; complex questions use the full ceiling (style must not shrink them).
 */
export function resolveAnswerOutputTokens(
  depth: AnswerDepthTier,
  style: AssistanceResponseStyle,
  configuredMax: number,
): number {
  const ceiling = Math.max(120, configuredMax);

  switch (depth) {
    case 'complex': {
      // Concise/detailed affects wording density, not whether complex answers get enough tokens.
      const styleBoost = style === 'detailed' ? 1 : 1;
      return Math.max(120, Math.min(ceiling, Math.floor(ceiling * styleBoost)));
    }
    case 'explanatory': {
      const styleFactor = style === 'detailed' ? 1.05 : style === 'balanced' ? 1 : 0.95;
      const target = Math.min(ceiling, Math.max(360, Math.floor(ceiling * 0.8)));
      return Math.max(120, Math.min(ceiling, Math.floor(target * styleFactor)));
    }
    default: {
      const styleFactor = style === 'detailed' ? 1.1 : style === 'balanced' ? 1 : 0.9;
      const target = Math.min(ceiling, Math.max(160, Math.floor(ceiling * 0.3)));
      return Math.max(120, Math.min(ceiling, Math.floor(target * styleFactor)));
    }
  }
}

/**
 * Completeness dimensions for complex technical/architecture answers.
 * Applied only when relevant to the question — not a fixed payment essay template.
 */
const COMPLEX_COMPLETENESS_POLICY = [
  "Identify the central problem and the user's explicit constraints.",
  'Address each major requested component; do not answer only the final clause.',
  'Explain the recommended design and how its components interact — mechanisms and cause/effect, not a generic checklist of pattern names.',
  'Distinguish essential mechanisms from optional improvements. Prefer the strongest simple fit (unique constraints, conditional updates, transactions) before reflexive distributed locks.',
  'When concurrency or shared work is involved: describe atomic claim/coordination (not a naive check-then-set), durable operation state separate from a short-lived lock, and ownership-safe release.',
  'When leases/locks expire: discuss stale workers, ownership tokens / fencing or equivalent versioned rejection, and why an expiring lock alone is not enough.',
  'When external side effects exist (payments, emails, charges): require provider-side idempotency with the same stable operation key; account for timeouts where the remote side may have succeeded. Distinguish checking provider status from blindly retrying an uncertain payment with a new key.',
  'Distinguish local DB transaction boundaries from distributed operations involving external services; do not claim one local transaction atomically covers an external charge.',
  'When retries/crashes matter: cover abandoned work, duplicate delivery, ambiguous outcomes, bounded retries, reconciliation, and recovering operation state. Treat queue deduplication as an optimization, not the sole correctness guarantee.',
  'When multi-region failover is in scope: write ownership / split-brain prevention, replication durability trade-offs, and safe failback — not only eventual merge after dual writers.',
  'When event pipelines are in scope: separate ordering, dedupe, durable log vs durable results, and ack vs atomic state commit.',
  'When caches are in scope: separate freshness requirements from performance; stampede controls when relevant.',
  'When recurring billing is in scope: distinct idempotency keys per logical payment attempt / cycle — not one key forever.',
  'State correctness properties and their limits: coordination vs durable idempotency vs external side-effect safety. Avoid absolute "guarantees/always/prevents" wording unless assumptions are explicit. Do not claim Redis/Redlock alone guarantees exactly-once external processing under all failure modes.',
  'Include concise practical steps or pseudocode only when they materially improve the answer.',
  'If this is a follow-up, add the newly requested detail rather than restarting the full design.',
  "Finish with a short practical note on the design's most important correctness limits when appropriate — do not restate the opening sentence.",
].join(' ');

export function buildAnswerDepthGuidance(
  depth: AnswerDepthTier,
  style: AssistanceResponseStyle,
  questionText?: string,
): string {
  const parts =
    questionText && depth !== 'simple' ? extractSubstantiveParts(questionText) : ([] as string[]);
  const partsBlock =
    parts.length >= 2
      ? ` Substantive parts to cover:\n${parts.map((part, index) => `${index + 1}. ${part}`).join('\n')}`
      : '';

  switch (depth) {
    case 'simple':
      return [
        'Answer depth: simple factual — answer directly and briefly.',
        'One short explanation only when useful; avoid examples and repetitive conclusions.',
        style === 'detailed'
          ? 'Even in detailed style, do not pad a simple factual question.'
          : 'Keep this concise.',
      ].join(' ');
    case 'explanatory':
      return [
        'Answer depth: explanatory/practical — explain the key mechanism.',
        'Give a practical sequence or short example when it helps; note important implementation considerations.',
        'Distinguish the recommended approach from optional alternatives.',
        style === 'concise'
          ? 'Stay relatively tight, but do not omit the mechanism that answers the question.'
          : 'Match the selected style without omitting essential steps.',
        partsBlock,
      ]
        .filter(Boolean)
        .join(' ');
    default:
      return [
        'Answer depth: complex technical/architecture.',
        'Be complete for the problem difficulty — dense and precise, not padded.',
        COMPLEX_COMPLETENESS_POLICY,
        style === 'concise'
          ? 'Style remains concise in wording: omit filler, not essential mechanisms, failure modes, or guarantee limits.'
          : 'Match the selected style with thorough coverage of relevant mechanisms.',
        partsBlock,
      ]
        .filter(Boolean)
        .join(' ');
  }
}

/** Safe plan metadata for diagnostics/tests — never includes question or answer text. */
export function planAnswerGeneration(options: {
  readonly questionText: string;
  readonly triggerType?: AssistanceTriggerType;
  readonly responseStyle: AssistanceResponseStyle;
  readonly configuredMaxOutputTokens: number;
}): {
  readonly depth: AnswerDepthTier;
  readonly maxOutputTokens: number;
  readonly substantivePartCount: number;
} {
  const depth = classifyAnswerDepth(options.questionText, options.triggerType);
  return {
    depth,
    maxOutputTokens: resolveAnswerOutputTokens(
      depth,
      options.responseStyle,
      options.configuredMaxOutputTokens,
    ),
    substantivePartCount: extractSubstantiveParts(options.questionText).length,
  };
}
