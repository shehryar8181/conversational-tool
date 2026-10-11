import type { AssistanceResponseStyle, AssistanceTriggerType } from '@project/realtime';

/** Heuristic answer-depth tier — no extra model call. */
export type AnswerDepthTier = 'simple' | 'explanatory' | 'complex';

const COMPLEX_HINT =
  /\b(architect|architecture|distributed|microservice|concurrency|idempoten|exactly.?once|at.?least.?once|trade-?offs?|scalability|consistency|consensus|failover|shard|replication|circuit.?breaker|backpressure|saga|eventual consistency|system design|design (a|an|the)|how would you (design|build|implement|scale)|compare .+ and|failure (mode|handling|recovery)|race condition|deadlock|throughput|availability|retry|retries|locking|lock|queue|kafka|redis|postgres|transaction)\b/i;

const EXPLANATORY_HINT =
  /\b(how (does|do|can|would|to)|why (does|do|is|are|would)|explain|walk me through|what happens if|implement|difference between|trade-?off)\b/i;

/**
 * Classify depth from the full question text (and optional trigger).
 * Uses M15 metadata when present; never invents a second classification model call.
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
  const multiPart =
    questionMarks >= 2 ||
    /\b(and also|as well as|in addition|, and what\b|first\b.+\bsecond\b|\b1\)|\b2\))/i.test(q);

  if (COMPLEX_HINT.test(q) || words >= 55 || (words >= 35 && multiPart)) {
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
 * Resolve a validated output-token budget within the configured ceiling.
 * Simple questions stay small; complex questions may use the full configured max.
 */
export function resolveAnswerOutputTokens(
  depth: AnswerDepthTier,
  style: AssistanceResponseStyle,
  configuredMax: number,
): number {
  const ceiling = Math.max(120, configuredMax);
  const styleFactor = style === 'detailed' ? 1.1 : style === 'balanced' ? 1 : 0.95;

  let target: number;
  switch (depth) {
    case 'complex':
      target = ceiling;
      break;
    case 'explanatory':
      target = Math.min(ceiling, Math.max(320, Math.floor(ceiling * 0.75)));
      break;
    default:
      target = Math.min(ceiling, Math.max(160, Math.floor(ceiling * 0.35)));
      break;
  }

  return Math.max(120, Math.min(ceiling, Math.floor(target * styleFactor)));
}

export function buildAnswerDepthGuidance(
  depth: AnswerDepthTier,
  style: AssistanceResponseStyle,
): string {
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
      ].join(' ');
    default:
      return [
        'Answer depth: complex technical/architecture — cover every substantive part of the question.',
        'State the core design and how components interact; explain important mechanisms and invariants.',
        'Address concurrency, retries, failure recovery, and operational edge cases when relevant.',
        'Explain critical trade-offs and the limits of any claimed guarantee; do not claim exactly-once delivery unless the mechanism truly provides it.',
        'Use a concrete implementation sketch or pseudocode only when it materially improves understanding.',
        'Distinguish prevention, detection, recovery, and correctness.',
        style === 'concise'
          ? 'Prefer dense clarity over essays, but do not omit essential constraints just to stay short.'
          : 'Be thorough relative to the problem complexity without padding.',
      ].join(' ');
  }
}
