/**
 * Mock-interview answer-quality evaluators (content coverage + delivery heuristics).
 * Pattern-based fixtures for regression tests — not a live rewrite engine.
 */

import {
  containsDiscouragedFiller,
  containsRepetitiveCloser,
  looksFormulaicTechnicalBoilerplate,
  looksLikeQuestionRestatement,
  looksOverlyTemplated,
  passesHumanizationHeuristics,
} from './humanization-policy.js';

export interface QualityDimension {
  readonly id: string;
  readonly label: string;
  readonly patterns: readonly RegExp[];
  /** If true, matching this dimension fails the case (anti-patterns). */
  readonly forbidden?: boolean;
}

export interface QualityCase {
  readonly id: string;
  readonly question: string;
  readonly followUpQuestion?: string;
  readonly required: readonly string[];
  readonly dimensions: readonly QualityDimension[];
  /** Optional second-answer dimensions for follow-up depth cases. */
  readonly followUpRequired?: readonly string[];
  readonly followUpDimensions?: readonly QualityDimension[];
}

function evaluateDimensions(
  answerText: string,
  dimensions: readonly QualityDimension[],
  required: readonly string[],
): { passed: boolean; hit: string[]; missing: string[]; forbiddenHits: string[] } {
  const text = answerText.trim();
  const hit: string[] = [];
  const missing: string[] = [];
  const forbiddenHits: string[] = [];

  for (const dimension of dimensions) {
    const matched = dimension.patterns.some((pattern) => pattern.test(text));
    if (dimension.forbidden) {
      if (matched) {
        forbiddenHits.push(dimension.id);
      }
      continue;
    }
    if (matched) {
      hit.push(dimension.id);
    } else if (required.includes(dimension.id)) {
      missing.push(dimension.id);
    }
  }

  return {
    passed: missing.length === 0 && forbiddenHits.length === 0,
    hit,
    missing,
    forbiddenHits,
  };
}

export function evaluateQualityCase(
  caseDef: QualityCase,
  answerText: string,
  options?: { followUpAnswerText?: string },
): {
  readonly passed: boolean;
  readonly hit: readonly string[];
  readonly missing: readonly string[];
  readonly forbiddenHits: readonly string[];
  readonly followUp?: {
    readonly passed: boolean;
    readonly hit: readonly string[];
    readonly missing: readonly string[];
    readonly repeatsPriorVerbatim: boolean;
  };
} {
  const primary = evaluateDimensions(answerText, caseDef.dimensions, caseDef.required);
  let followUp:
    | {
        passed: boolean;
        hit: string[];
        missing: string[];
        repeatsPriorVerbatim: boolean;
      }
    | undefined;

  if (caseDef.followUpQuestion && options?.followUpAnswerText && caseDef.followUpDimensions) {
    const second = evaluateDimensions(
      options.followUpAnswerText,
      caseDef.followUpDimensions,
      caseDef.followUpRequired ?? [],
    );
    const normalizedPrior = answerText.trim().replace(/\s+/g, ' ').toLowerCase();
    const normalizedNext = options.followUpAnswerText.trim().replace(/\s+/g, ' ').toLowerCase();
    const repeatsPriorVerbatim =
      normalizedNext.length > 40 &&
      (normalizedNext === normalizedPrior ||
        (normalizedPrior.length > 80 && normalizedNext.includes(normalizedPrior.slice(0, 120))));
    followUp = {
      ...second,
      passed: second.passed && !repeatsPriorVerbatim,
      repeatsPriorVerbatim,
    };
  }

  return {
    passed: primary.passed && (followUp ? followUp.passed : true),
    hit: primary.hit,
    missing: primary.missing,
    forbiddenHits: primary.forbiddenHits,
    followUp,
  };
}

export const looksFormulaicTechnicalDelivery = looksFormulaicTechnicalBoilerplate;

export function passesNaturalDeliveryHeuristics(answerText: string): boolean {
  return passesHumanizationHeuristics(answerText);
}

export const MOCK_INTERVIEW_QUALITY_CASES: readonly QualityCase[] = [
  {
    id: 'duplicate-order-prevention',
    question:
      'A request to create an order times out and the client retries. How do you prevent duplicate orders under concurrent requests?',
    required: ['idempotency_key', 'uniqueness', 'concurrency', 'resolve_original'],
    dimensions: [
      {
        id: 'idempotency_key',
        label: 'Stable idempotency key',
        patterns: [/\bidempotenc(y|y key)/i, /\bstable\b.{0,40}\bkey\b/i],
      },
      {
        id: 'uniqueness',
        label: 'Database uniqueness',
        patterns: [
          /\bunique (constraint|index|key)\b/i,
          /\buniqueness\b/i,
          /\bconflicts?\b/i,
          /\bupsert\b/i,
        ],
      },
      {
        id: 'concurrency',
        label: 'Concurrency / race awareness',
        patterns: [
          /\bconcurren/i,
          /\brace\b/i,
          /\batomic/i,
          /\bcheck[- ]then[- ](act|set)\b/i,
        ],
      },
      {
        id: 'resolve_original',
        label: 'Return or resolve original operation',
        patterns: [
          /\b(return|resolve|reuse|look up)\b.{0,50}\b(original|existing|same)\b/i,
          /\balready (created|exists|processed)\b/i,
        ],
      },
      {
        id: 'naive_read_only',
        label: 'Forbids preliminary-read-only as sufficient',
        forbidden: true,
        patterns: [
          /\b(just|simply|only)\b.{0,40}\b(check|read|select).{0,40}\b(if|whether).{0,40}\bexist/i,
          /\bread (first|before).{0,40}\b(enough|sufficient|prevent)\b/i,
        ],
      },
    ],
  },
  {
    id: 'payment-db-consistency',
    question:
      'Payment succeeds, but the application crashes before recording that the order is paid. How do you recover?',
    required: ['provider_vs_local', 'idempotent_events', 'reconciliation'],
    dimensions: [
      {
        id: 'provider_vs_local',
        label: 'Provider state vs local DB',
        patterns: [
          /\b(provider|stripe|psp|payment service)\b.{0,60}\b(source of truth|authoritative|truth)\b/i,
          /\b(local|our)\b.{0,30}\b(database|db|order)\b.{0,50}\b(provider|payment)\b/i,
          /\bpayment\b.{0,40}\b(succeeded|success)\b.{0,60}\b(local|database|db|order)\b/i,
        ],
      },
      {
        id: 'idempotent_events',
        label: 'Idempotent event / webhook handling',
        patterns: [
          /\bidempoten.{0,40}\b(webhook|event|handler|process)/i,
          /\b(webhook|event)\b.{0,40}\bidempoten/i,
          /\bprovider event (id|ids)\b/i,
        ],
      },
      {
        id: 'reconciliation',
        label: 'Reconciliation / recovery',
        patterns: [/\breconcil/i, /\brecover/i, /\boutbox\b/i, /\bpoll.{0,30}\b(status|provider)\b/i],
      },
      {
        id: 'false_atomic_external',
        label: 'Forbids claiming local txn covers external payment',
        forbidden: true,
        patterns: [
          /\b(wrap|put|include|combine)\b.{0,40}\b(payment|charge|stripe)\b.{0,50}\b(single|one|same)\b.{0,20}\b(database )?transaction\b/i,
          /\b(payment|charge|stripe)\b.{0,40}\band\b.{0,40}\b(order|database|db)\b.{0,40}\b(in|into|inside)\b.{0,20}\b(a |one |single )?(database )?transaction\b/i,
        ],
      },
    ],
  },
  {
    id: 'transactional-outbox',
    question: 'What does the transactional outbox solve?',
    required: ['same_txn_persist', 'delivery_at_least_once'],
    dimensions: [
      {
        id: 'same_txn_persist',
        label: 'Atomic local change + outbox row',
        patterns: [
          /\b(same|one|single)\b.{0,30}\btransaction\b.{0,80}\b(outbox|event)\b/i,
          /\boutbox\b.{0,80}\b(same|one|single)\b.{0,30}\btransaction\b/i,
          /\batomic(ally)?\b.{0,50}\b(persist|write|insert).{0,50}\b(outbox|event)\b/i,
        ],
      },
      {
        id: 'delivery_at_least_once',
        label: 'Delivery may duplicate; consumers must handle it',
        patterns: [
          /\bat[- ]least[- ]once\b/i,
          /\b(more than once|duplicate|duplicates)\b.{0,50}\b(deliver|consumer|consume)/i,
          /\bconsumer.{0,40}\b(idempoten|duplicate)/i,
        ],
      },
      {
        id: 'false_payment_atomic',
        label: 'Forbids claiming outbox makes payment+DB one atomic txn',
        forbidden: true,
        patterns: [
          /\boutbox\b(?!.{0,40}\b(does not|doesn't|cannot|can't|not)\b).{0,60}\b(makes|make|guarantees?)\b.{0,60}\bpayment\b.{0,40}\batomic/i,
          /\boutbox\b(?!.{0,40}\b(does not|doesn't|cannot|can't|not)\b).{0,80}\bpayment\b.{0,40}\b(and|,)\b.{0,40}\b(database|db)\b.{0,40}\b(one|single|same)\b.{0,20}\btransaction\b/i,
        ],
      },
    ],
  },
  {
    id: 'uncertain-payment-outcome',
    question:
      'The payment request times out and you cannot determine whether the charge succeeded. What should the worker do?',
    required: ['uncertain_state', 'check_or_safe_retry'],
    dimensions: [
      {
        id: 'uncertain_state',
        label: 'Preserve pending/uncertain state',
        patterns: [
          /\b(pending|uncertain|unknown|in[- ]doubt|ambiguous)\b/i,
          /\bdo not (assume|treat|mark).{0,40}\b(failed|succeeded)\b/i,
        ],
      },
      {
        id: 'check_or_safe_retry',
        label: 'Check provider status or same-key retry',
        patterns: [
          /\b(check|query|fetch|look up)\b.{0,40}\b(status|provider|payment)\b/i,
          /\bsame\b.{0,30}\bidempotenc/i,
          /\bretr(y|ies)\b.{0,50}\bidempotenc/i,
        ],
      },
      {
        id: 'blind_new_charge',
        label: 'Forbids new charge merely because of timeout',
        forbidden: true,
        patterns: [
          /\b(just|simply|immediately)\b.{0,30}\b(retry|charge|pay)\b.{0,40}\b(new|another|different)\b.{0,30}\b(key|payment|charge)\b/i,
          /\bnew (charge|payment)\b.{0,40}\bbecause.{0,40}\btimeout\b/i,
          /\bretry with a (new|fresh|different) (idempotency )?key\b/i,
        ],
      },
    ],
  },
  {
    id: 'distributed-rate-limiting',
    question: 'How would you implement consistent rate limits across multiple API instances?',
    required: ['shared_atomic', 'algorithm_or_store', 'failure_or_latency'],
    dimensions: [
      {
        id: 'shared_atomic',
        label: 'Shared atomic limiter',
        patterns: [
          /\bredis\b/i,
          /\bshared\b.{0,40}\b(store|counter|state|limiter)\b/i,
          /\batomic\b/i,
        ],
      },
      {
        id: 'algorithm_or_store',
        label: 'Algorithm / limiter behavior',
        patterns: [
          /\b(token bucket|leaky bucket|sliding window|fixed window|sorted set)\b/i,
          /\bincr\b/i,
          /\blua\b/i,
          /\brate limi/i,
        ],
      },
      {
        id: 'failure_or_latency',
        label: 'Latency or shared-store failure policy',
        patterns: [
          /\b(latency|rtt|network)\b/i,
          /\b(fail[- ]?(open|closed)|degrad)/i,
          /\bif redis (is )?(down|unavailable|fails)\b/i,
          /\bavailability\b/i,
        ],
      },
      {
        id: 'per_process_only',
        label: 'Forbids uncoordinated per-process counter as global solution',
        forbidden: true,
        patterns: [
          /\b(each|every|per[- ])(process|instance|pod|server)\b.{0,40}\b(own|local|in[- ]memory)\b.{0,40}\b(counter|limit)\b(?!.{0,40}\b(can'?t|cannot|not|won'?t|insufficient)\b)/i,
          /\bin[- ]memory counter\b.{0,50}\b(enough|sufficient)\b(?!.{0,20}\b(not|never)\b)/i,
        ],
      },
    ],
  },
  {
    id: 'follow-up-depth',
    question:
      'How do you prevent duplicate order creation when clients retry after timeouts?',
    followUpQuestion:
      'How do database uniqueness and external payment idempotency keys work together in that design?',
    required: ['idempotency_key', 'uniqueness'],
    followUpRequired: ['db_uniqueness_detail', 'payment_key_detail'],
    dimensions: [
      {
        id: 'idempotency_key',
        label: 'Idempotency key',
        patterns: [/\bidempotenc/i],
      },
      {
        id: 'uniqueness',
        label: 'Uniqueness / dedupe',
        patterns: [/\bunique/i, /\bduplicate/i],
      },
    ],
    followUpDimensions: [
      {
        id: 'db_uniqueness_detail',
        label: 'Concrete DB uniqueness detail',
        patterns: [
          /\bunique (constraint|index)\b/i,
          /\buniqueness\b/i,
          /\bconflicts?\b/i,
          /\bon conflict\b/i,
          /\bupsert\b/i,
        ],
      },
      {
        id: 'payment_key_detail',
        label: 'External payment idempotency detail',
        patterns: [
          /\b(payment|provider|stripe)\b.{0,50}\bidempotenc/i,
          /\bidempotenc.{0,50}\b(payment|provider|stripe|charge)\b/i,
        ],
      },
    ],
  },
  {
    id: 'multi-region-failover',
    question:
      'How would you design a multi-region SaaS application that remains available when an entire region goes down, prevents data loss during failover, and avoids conflicting writes when the original region comes back online?',
    required: ['write_authority', 'replication_tradeoff', 'split_brain', 'safe_recovery'],
    dimensions: [
      {
        id: 'write_authority',
        label: 'Explicit write ownership / primary',
        patterns: [
          /\b(primary|write region|write ownership|single writer|leader)\b/i,
          /\b(quorum|fencing|lease)\b/i,
        ],
      },
      {
        id: 'replication_tradeoff',
        label: 'Sync vs async / RPO trade-off',
        patterns: [
          /\b(synchronous|asynchronous)\b.{0,60}\b(replicat|rpo|data loss)\b/i,
          /\b(rpo|data loss)\b.{0,60}\b(sync|async|replicat)\b/i,
          /\breplicat.{0,40}\b(trade-?off|availability|durability)\b/i,
        ],
      },
      {
        id: 'split_brain',
        label: 'Split-brain / dual-writer prevention',
        patterns: [
          /\bsplit[- ]?brain\b/i,
          /\b(both|two|dual)\b.{0,40}\b(regions?|primaries?)\b.{0,50}\b(writ|accept)\b/i,
          /\bfenc/i,
        ],
      },
      {
        id: 'safe_recovery',
        label: 'Safe failover / failback',
        patterns: [
          /\bfailback\b/i,
          /\bfailover\b.{0,60}\b(safe|fence|demote|revoke)\b/i,
          /\b(demote|revoke|fence).{0,40}\b(old|original|failed)\b.{0,30}\bregion\b/i,
        ],
      },
      {
        id: 'lww_active_active_default',
        label: 'Forbids reflexive LWW / active-active as the answer',
        forbidden: true,
        patterns: [
          /\bjust use (active[- ]?active|last[- ]?writer[- ]?wins)\b/i,
          /\blast[- ]?writer[- ]?wins\b.{0,40}\b(enough|fine|solves)\b/i,
        ],
      },
      {
        id: 'false_zero_loss',
        label: 'Forbids zero data loss with async-only design',
        forbidden: true,
        patterns: [
          /\basync(hronous)?\b(?!.{0,80}\b(cannot|can'?t|never|not|alone)\b).{0,80}\b(zero|no)\b.{0,20}\bdata loss\b/i,
          /\b(guarantee|guarantees|always)\b.{0,40}\b(zero|no)\b.{0,20}\bdata loss\b/i,
        ],
      },
    ],
  },
  {
    id: 'production-latency',
    question:
      'p95 and p99 latency spiked on a core API while CPU and memory look normal. How do you investigate and mitigate?',
    required: ['narrow_bottleneck', 'evidence_first', 'small_mitigation'],
    dimensions: [
      {
        id: 'narrow_bottleneck',
        label: 'Narrow where latency occurs',
        patterns: [
          /\b(trace|tracing|breakdown|where (time|latency) is spent)\b/i,
          /\b(database|db|dependency|pool|lock|queue|network)\b/i,
        ],
      },
      {
        id: 'evidence_first',
        label: 'Evidence / segmentation before fixes',
        patterns: [
          /\b(hypothesis|evidence|segment|endpoint|region|recent (change|deploy))\b/i,
          /\bcompar/i,
        ],
      },
      {
        id: 'small_mitigation',
        label: 'Small reversible mitigation / staged fix',
        patterns: [
          /\b(mitigation|rollback|staged|reversible|feature flag)\b/i,
          /\bsmall(est)?\b.{0,30}\b(fix|change|mitigation)\b/i,
        ],
      },
      {
        id: 'premature_scale_cache',
        label: 'Forbids scaling/cache before bottleneck',
        forbidden: true,
        patterns: [
          /\b(just|simply|immediately)\b.{0,30}\b(scale|add (more )?cache|increase replicas)\b/i,
          /\bfirst\b.{0,20}\b(scale out|add caching)\b/i,
        ],
      },
    ],
  },
  {
    id: 'event-processing',
    question:
      'How would you process a high volume of events with correct ordering where required, without losing work or applying side effects twice?',
    required: ['delivery_vs_effect', 'ordering_or_dedupe', 'durable_and_commit'],
    dimensions: [
      {
        id: 'delivery_vs_effect',
        label: 'Delivery vs business-effect semantics',
        patterns: [
          /\b(at[- ]least[- ]once|exactly[- ]once|delivery)\b/i,
          /\b(business|side )effect|idempoten/i,
        ],
      },
      {
        id: 'ordering_or_dedupe',
        label: 'Ordering distinct from dedupe',
        patterns: [
          /\border(ing)?\b/i,
          /\bdedup/i,
          /\bpartition key\b/i,
        ],
      },
      {
        id: 'durable_and_commit',
        label: 'Durable log / consumer position / state commit',
        patterns: [
          /\b(offset|consumer position|checkpoint)\b/i,
          /\b(ack|acknowledge)\b/i,
          /\b(atomic|transaction).{0,40}\b(state|commit|offset)\b/i,
          /\bdurable\b/i,
        ],
      },
      {
        id: 'conflated_delay_window',
        label: 'Forbids delay-window as universal ordering fix',
        forbidden: true,
        patterns: [
          /\b(just|simply)\b.{0,30}\b(delay|wait)\b.{0,40}\b(order|out[- ]of[- ]order)\b/i,
          /\bfixed (delay|window)\b.{0,40}\b(always|guarantees?)\b.{0,30}\border/i,
        ],
      },
    ],
  },
  {
    id: 'cache-freshness',
    question:
      'Users sometimes see stale account permissions after a role change. How should caching and freshness work, including stampede prevention?',
    required: ['freshness_vs_perf', 'invalidation_or_bypass', 'stampede'],
    dimensions: [
      {
        id: 'freshness_vs_perf',
        label: 'Freshness vs performance distinction',
        patterns: [
          /\bfresh/i,
          /\b(source of truth|authoritative|bypass)\b/i,
          /\bperformance|latency\b/i,
        ],
      },
      {
        id: 'invalidation_or_bypass',
        label: 'Invalidation / versioning / bypass',
        patterns: [
          /\binvalidat/i,
          /\bversion/i,
          /\bbypass\b/i,
          /\bconditional\b/i,
        ],
      },
      {
        id: 'stampede',
        label: 'Stampede prevention',
        patterns: [
          /\bstampede\b/i,
          /\b(single[- ]flight|coalesc|jitter|stale[- ]while[- ]revalidate)\b/i,
        ],
      },
      {
        id: 'timestamp_as_truth',
        label: 'Forbids cached timestamp as source-of-truth proof',
        forbidden: true,
        patterns: [
          /\b(just|simply)\b.{0,30}\b(check|compare)\b.{0,30}\b(cached )?timestamp\b.{0,40}\b(enough|guarantees?|ensures?)\b/i,
          /\bcached timestamp\b.{0,40}\b(proves|guarantees?|means)\b.{0,40}\b(fresh|source of truth)\b/i,
        ],
      },
    ],
  },
  {
    id: 'subscription-billing',
    question:
      'How do you charge a monthly subscription safely when the provider call can time out and renewals must not double-bill across cycles?',
    required: ['attempt_vs_cycle', 'same_key_retry', 'webhook_or_reconcil'],
    dimensions: [
      {
        id: 'attempt_vs_cycle',
        label: 'Attempt vs billing cycle distinction',
        patterns: [
          /\b(billing )?cycle\b/i,
          /\b(attempt|renewal|period)\b/i,
          /\bdistinct\b.{0,40}\b(key|cycle|charge)\b/i,
        ],
      },
      {
        id: 'same_key_retry',
        label: 'Same-key retry for one attempt',
        patterns: [
          /\bsame\b.{0,30}\bidempotenc/i,
          /\bidempotenc.{0,50}\bretr(y|ies)\b/i,
          /\bretr(y|ies)\b.{0,50}\b(same|idempotenc)/i,
        ],
      },
      {
        id: 'webhook_or_reconcil',
        label: 'Webhook dedupe / reconciliation',
        patterns: [/\bwebhook\b/i, /\breconcil/i, /\bevent (id|dedup)/i],
      },
      {
        id: 'one_key_forever',
        label: 'Forbids one idempotency key for all cycles',
        forbidden: true,
        patterns: [
          /\b(one|single|same)\b.{0,20}\bidempotency key\b.{0,50}\b(every|all|each)\b.{0,20}\b(month|cycle|renewal)\b/i,
          /\breuse (the )?same (idempotency )?key (for|across) (all|every) (billing )?cycle/i,
        ],
      },
    ],
  },
];

/** Representative good fixtures for unit tests (not live model output). */
export const MOCK_INTERVIEW_GOOD_ANSWERS: Readonly<Record<string, { answer: string; followUp?: string }>> =
  {
    'duplicate-order-prevention': {
      answer:
        "I'd treat create-order as an idempotent operation keyed by a client-supplied idempotency key. Persist the key with a unique constraint so concurrent retries collide atomically, then return the original order instead of inserting another. A preliminary read alone isn't enough under races — uniqueness (or an atomic upsert) is what makes the winner clear.",
    },
    'payment-db-consistency': {
      answer:
        "The payment provider's charge state is authoritative for whether money moved; the local order row is a separate concern. I'd recover via idempotent webhook/event handling keyed by the provider event id, plus reconciliation jobs that re-check unsettled orders against the provider. A local database transaction can't atomically include the external payment call.",
    },
    'transactional-outbox': {
      answer:
        'The transactional outbox keeps the business row change and the outgoing event insert in the same database transaction so you never commit local state without a durable intent to publish. Publishing is still at-least-once, so consumers must handle duplicates — the outbox does not make an external payment and the local DB update one atomic distributed transaction.',
    },
    'uncertain-payment-outcome': {
      answer:
        "Keep the operation in an uncertain/pending state. Check the provider's payment status for that attempt, or safely retry using the same supported idempotency key. Don't open a new charge with a new key just because the HTTP call timed out — the original charge may already have succeeded.",
    },
    'distributed-rate-limiting': {
      answer:
        "I'd use a shared Redis-backed limiter so every API instance consults the same atomic counter or token bucket (for example via INCR/Lua or a sliding window). That adds a small Redis RTT, and you need an explicit fail-open or fail-closed policy if Redis is unavailable — uncoordinated local counters cannot enforce a global limit.",
    },
    'follow-up-depth': {
      answer:
        "I'd key create-order on a stable idempotency key and enforce uniqueness so retries don't create a second order.",
      followUp:
        "Database uniqueness enforces one local order row per idempotency key — conflicts resolve to the existing row. The payment provider gets the same stable idempotency key (or a deterministic derivative) so retries after timeouts don't create a second charge even if two workers race.",
    },
    'multi-region-failover': {
      answer:
        "I'd run a single primary write region with synchronous replication to a hot standby when RPO must be near-zero, accepting the availability hit of waiting on the replica. On region failure, fence the old primary (lease/quorum) before promoting the standby so both regions cannot accept authoritative writes — that is the split-brain control. Failback only after the recovering region is demoted and caught up; async replication alone cannot honestly promise zero data loss for acknowledged writes.",
    },
    'production-latency': {
      answer:
        "I'd start by tracing the slow requests to see where time is spent — app code, DB, pools, locks, or an external dependency — and segment by endpoint and recent deploys while CPU looks fine. From that evidence I'd form a hypothesis, apply the smallest reversible mitigation for customer impact, then stage the real fix with monitoring and a clear rollback.",
    },
    'event-processing': {
      answer:
        "I'd treat the log as durable at-least-once delivery and make business effects idempotent separately from ordering. Partition by the entity that needs order, track consumer offsets, and commit application state with the processed position when the store allows — otherwise recover by replaying idempotently after a crash. A fixed delay window is not a universal fix for out-of-order events.",
    },
    'cache-freshness': {
      answer:
        "Permissions need stronger freshness than a typical cache-aside latency optimization, so I'd invalidate or version on role change and bypass or conditionally revalidate rather than trusting a cached timestamp as proof of truth. For hot keys I'd use single-flight refresh or TTL jitter to prevent stampedes; stale-while-revalidate is a poor fit for authorization reads.",
    },
    'subscription-billing': {
      answer:
        "Each renewal attempt gets its own stable idempotency key for retries of that attempt, and a new billing cycle uses a different key so months don't collapse into one charge. On timeout I'd keep the attempt pending, check the provider or safely retry with the same key, dedupe webhooks by event id, and reconcile — never open a new charge for an uncertain attempt, and never reuse one key across every cycle.",
    },
  };

/** Natural delivery good/bad pairs for Test 7. */
export const NATURAL_DELIVERY_EVAL_CASES = [
  {
    id: 'natural-idempotency',
    goodAnswer:
      "I'd use a stable idempotency key plus a unique constraint so concurrent retries converge on one order, then return that original result.",
    badAnswer:
      'One effective way to ensure consistency is to use idempotency. Additionally, this approach ensures uniqueness. Furthermore, to ensure safety, use locks. In conclusion, this approach ensures no duplicates.',
  },
  {
    id: 'natural-multi-region',
    goodAnswer:
      "I'd keep writes in one primary region, sync-replicate when RPO is tight, and fence the old primary before promoting a standby so we don't get split-brain on failback.",
    badAnswer:
      'A robust system requires multi-region. To ensure availability, use active-active. Additionally, this comprehensive approach ensures consistency. Furthermore, to ensure safety, reconcile everything. In conclusion, this approach ensures zero data loss.',
  },
] as const;

export {
  containsDiscouragedFiller,
  containsRepetitiveCloser,
  looksLikeQuestionRestatement,
  looksOverlyTemplated,
};
