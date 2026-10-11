/**
 * Content-coverage evaluators for M17 answer quality.
 * Pattern-based — wording may vary; used in tests, not as a rewrite engine.
 */

export const DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION = [
  'We have an asynchronous order-processing endpoint backed by a queue such as BullMQ with Redis.',
  'Duplicate requests can arrive within milliseconds and multiple horizontally scaled workers may try to process the same order.',
  'How would you design Redis-based distributed locking and idempotency to prevent duplicate payment processing,',
  'without relying solely on database unique constraints?',
  'Include how you handle lock expiry, stale workers, payment-provider retries after timeouts, and what guarantees you actually get.',
].join(' ');

export type CoverageDimensionId =
  | 'operation_identity'
  | 'atomic_coordination'
  | 'durable_state'
  | 'lock_expiry_stale_worker'
  | 'ownership_or_fencing'
  | 'provider_idempotency'
  | 'crash_recovery_retries'
  | 'queue_dedup_limits'
  | 'guarantee_limits';

export interface CoverageDimension {
  readonly id: CoverageDimensionId;
  readonly label: string;
  readonly patterns: readonly RegExp[];
}

export const DISTRIBUTED_LOCKING_COVERAGE_DIMENSIONS: readonly CoverageDimension[] = [
  {
    id: 'operation_identity',
    label: 'Stable operation / idempotency identity',
    patterns: [
      /\bidempotenc(y|y key|y keys)\b/i,
      /\b(stable|logical)\b.{0,40}\b(operation|key|identity)\b/i,
      /\bsame\b.{0,30}\b(key|operation)\b/i,
    ],
  },
  {
    id: 'atomic_coordination',
    label: 'Atomic coordination / claim',
    patterns: [
      /\b(atomic|atomically)\b/i,
      /\b(setnx|set if not|compare-and-set|cas|claim)\b/i,
      /\bcheck[- ]then[- ]set\b/i,
      /\bdistributed lock\b/i,
      /\bredlock\b/i,
    ],
  },
  {
    id: 'durable_state',
    label: 'Durable operation state distinct from lock',
    patterns: [
      /\b(pending|processing|succeeded|failed|retryable)\b/i,
      /\b(durable|persistent)\b.{0,40}\b(state|record|status)\b/i,
      /\block\b.{0,40}\b(not|alone|isn'?t|is not)\b.{0,40}\b(enough|sufficient|record|success)\b/i,
      /\boperation state\b/i,
    ],
  },
  {
    id: 'lock_expiry_stale_worker',
    label: 'Lock expiry / stale workers',
    patterns: [
      /\b(ttl|lease|expir(y|e|es|ed|ation))\b/i,
      /\bstale\b/i,
      /\b(paused|resume[sd]?)\b.{0,40}\block\b/i,
    ],
  },
  {
    id: 'ownership_or_fencing',
    label: 'Ownership token / fencing',
    patterns: [
      /\bfencing\b/i,
      /\bownership\b/i,
      /\b(token|version)\b.{0,30}\b(lock|lease|write|reject)\b/i,
      /\bconditional (release|write)\b/i,
    ],
  },
  {
    id: 'provider_idempotency',
    label: 'Payment / provider idempotency',
    patterns: [
      /\b(payment )?provider\b.{0,40}\bidempoten/i,
      /\bidempoten.{0,40}\b(payment|provider|stripe|charge)\b/i,
      /\b(charge|payment)\b.{0,50}\b(idempoten|same key)\b/i,
      /\btimeout\b.{0,60}\b(succeed|succeeded|charged|remote)\b/i,
    ],
  },
  {
    id: 'crash_recovery_retries',
    label: 'Crash recovery / retries',
    patterns: [
      /\b(crash|recover(y|ing)?|reconcil)/i,
      /\bretr(y|ies|ied)\b/i,
      /\babandon/i,
      /\bambiguous\b/i,
    ],
  },
  {
    id: 'queue_dedup_limits',
    label: 'Queue dedup as optimization, not sole guarantee',
    patterns: [
      /\b(bullmq|queue)\b.{0,50}\b(dedup|deduplicat)/i,
      /\bdeduplicat.{0,50}\b(not|alone|only|optim)/i,
      /\b(not|never)\b.{0,40}\b(only|sole)\b.{0,40}\b(queue|dedup)/i,
    ],
  },
  {
    id: 'guarantee_limits',
    label: 'Correctness limits (no false exactly-once from lock alone)',
    patterns: [
      /\bexactly[- ]once\b/i,
      /\bat[- ]least[- ]once\b/i,
      /\b(does not|doesn't|cannot|can'?t|not)\b.{0,50}\b(guarantee|guarantees|alone)\b/i,
      /\blimit(s|ations)?\b/i,
      /\btrade-?offs?\b/i,
    ],
  },
];

export interface CoverageEvaluation {
  readonly passed: boolean;
  readonly hit: readonly CoverageDimensionId[];
  readonly missing: readonly CoverageDimensionId[];
  readonly hitCount: number;
  readonly requiredCount: number;
}

/**
 * Evaluates whether an answer covers the distributed-locking / payment-idempotency scenario.
 * Requires most dimensions; queue-dedup wording is optional if guarantee limits are clear.
 */
export function evaluateDistributedLockingIdempotencyCoverage(
  answerText: string,
): CoverageEvaluation {
  const text = answerText.trim();
  const hit: CoverageDimensionId[] = [];
  const missing: CoverageDimensionId[] = [];

  for (const dimension of DISTRIBUTED_LOCKING_COVERAGE_DIMENSIONS) {
    const matched = dimension.patterns.some((pattern) => pattern.test(text));
    if (matched) {
      hit.push(dimension.id);
    } else {
      missing.push(dimension.id);
    }
  }

  // Core dimensions that must be present for this regression scenario.
  const required: CoverageDimensionId[] = [
    'operation_identity',
    'atomic_coordination',
    'durable_state',
    'lock_expiry_stale_worker',
    'ownership_or_fencing',
    'provider_idempotency',
    'crash_recovery_retries',
    'guarantee_limits',
  ];
  const missingRequired = required.filter((id) => !hit.includes(id));

  return {
    passed: missingRequired.length === 0,
    hit,
    missing,
    hitCount: hit.length,
    requiredCount: required.length,
  };
}

/** Heuristic: simple answers should stay short. */
export function looksExcessivelyLongForSimple(answerText: string): boolean {
  const words = answerText.trim().split(/\s+/).filter(Boolean).length;
  return words > 80;
}

/** Heuristic: complex architecture answers should not be a couple of shallow sentences. */
export function looksTooShallowForComplex(answerText: string): boolean {
  const words = answerText.trim().split(/\s+/).filter(Boolean).length;
  return words < 120;
}
