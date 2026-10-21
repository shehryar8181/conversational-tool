/**
 * Shared technical-accuracy guidance for M17 answers.
 * Injected into the single answer-generation request — not a second pipeline.
 */

import type { AnswerDepthTier } from './answer-depth-policy.js';

const TECHNICAL_TOPIC_HINT =
  /\b(idempoten|transaction|outbox|webhook|reconcil|payment|order|concurrency|race|lock|queue|redis|postgres|unique constraint|rate limi|retry|timeout|exactly.?once|at.?least.?once|distributed|saga|fencing|dedup|multi[- ]?region|failover|split[- ]?brain|latency|p95|p99|kafka|event|cache|stampede|billing|subscription)\b/i;

/**
 * Core accuracy rules for technical, system-design, and complex architecture answers.
 * Prefer mechanisms and justified limits over absolute guarantees or pattern name-dropping.
 */
export const TECHNICAL_ACCURACY_POLICY = `Technical accuracy (precision over slogans):
- Explain the actual mechanism that solves the problem; do not replace explanation with a generic list of patterns.
- Distinguish a mechanism from a guarantee. Prefer "helps", "reduces", "makes races visible", or "under these assumptions" over "guarantees", "always", or "prevents" unless the claim is justified with stated assumptions.
- When relevant, name the transaction boundary, source of truth, concurrency control, and failure-recovery path.
- Distinguish a local database transaction from a distributed operation that includes an external service (payment provider, email, third-party API). A local DB transaction cannot atomically include an external charge.
- Explain what idempotency does and does not guarantee: same key + same logical operation tends to converge; it does not by itself prove exactly-once side effects under every failure mode.
- Prefer the strongest simple solution that fits: unique constraints, conditional updates, and transactions before reflexive distributed locks.
- For uncertain external financial outcomes: preserve a pending/uncertain state; check the provider's authoritative status or safely retry with the same supported idempotency key — never issue a new charge merely because a request timed out.
- Do not invent APIs, provider capabilities, database guarantees, or implementation details. When uncertain, say what must be verified.
- Include alternatives only when they clarify a meaningful trade-off; answer the asked question first.`;

const FOLLOW_UP_HINT =
  /\b(follow[- ]?up|building on|earlier|previous|you (said|mentioned)|what about|and (how|what|why)|specifically|in that case|for (the )?database|for payments?|go deeper|more detail)\b/i;

const MULTI_REGION_HINT =
  /\b(multi[- ]?region|cross[- ]?region|region(al)? (outage|failover|failback)|entire region|split[- ]?brain|active[- ]?active|active[- ]?passive|geo[- ]?(redundant|replication)|RTO|RPO)\b/i;

const LATENCY_HINT =
  /\b(p95|p99|tail latency|high latency|slow (endpoint|api|request)|latency (spike|regression|investigation|troubleshoot)|performance (issue|problem|regression))\b/i;

const EVENT_PROCESSING_HINT =
  /\b(event(-| )?(driven|processing|stream)|kafka|consumer lag|partition key|watermark|out[- ]of[- ]order|dedup(licat\w*)?|at[- ]least[- ]once|exactly[- ]once|offset commit|backpressure)\b/i;

const CACHE_HINT =
  /\b(cache(-| )?(aside|stampede|coalesc|invalidat|freshness|consistency)|stale[- ]while[- ]revalidate|ttl jitter|single[- ]flight)\b/i;

const BILLING_HINT =
  /\b(recurring|subscription|billing cycle|invoice|renewal|monthly charge|saas billing)\b/i;

export const MULTI_REGION_ACCURACY_GUIDANCE = `Multi-region / failover (when the question asks for regional outage resilience):
- Clarify availability goals and, when known or reasonably assumable, RTO/RPO — do not invent numeric SLOs as known facts.
- Distinguish synchronous vs asynchronous replication and the availability vs data-loss trade-off.
- Explain write ownership: quorum, fencing, leases, or a single primary write region so the failed and replacement regions cannot both accept conflicting authoritative writes (split-brain).
- Describe safe failover and failback, not only eventual reconciliation after dual writers.
- Do not default to active-active writes or last-writer-wins unless requirements explicitly allow weaker consistency.
- Never promise zero data loss if the replication design can lose acknowledged writes.`;

export const LATENCY_INVESTIGATION_GUIDANCE = `Production latency investigation (high p95/p99 while CPU/memory look normal):
- Start by narrowing where time is spent before proposing fixes — traces and latency breakdowns across app code, DB, pools, locks, queues, network, and external dependencies.
- Segment by endpoint, region, dependency, or request class; compare against recent deploys/config changes.
- Form hypotheses from observed evidence; do not dump a generic list of possible optimizations.
- Prefer the smallest reversible mitigation while impact is ongoing, then staged fixes with monitoring and rollback criteria.
- Do not recommend arbitrary scaling or cache tuning before the likely bottleneck is established.`;

export const EVENT_PROCESSING_ACCURACY_GUIDANCE = `High-volume event processing (when relevant):
- Distinguish delivery semantics from business-effect semantics; deduplication from ordering; durable log storage from durable processing results; queue acks from atomic commits of application state.
- Explain the durable log, partition key choice, consumer position, and idempotent handlers when those matter.
- Explain how app state and processed-message position are committed atomically when the stack supports it, or how recovery works when they cannot be committed together.
- State the actual ordering requirement; do not claim a fixed delay window always fixes out-of-order delivery. Use event-time watermarks, sequence numbers, late-event correction, or partition ordering only when appropriate.
- Cover backpressure and consumer lag under spikes.
- Do not promise an event is never lost or never processed twice without stating the assumptions that support the claim.`;

export const CACHE_ACCURACY_GUIDANCE = `Cache freshness and stampede prevention (when relevant):
- Distinguish ordinary cache-aside performance optimization from strict freshness / source-of-truth requirements.
- For stronger consistency needs: invalidation, versioning, conditional updates, or bypassing the cache — a cached timestamp alone does not prove the cache matches the source of truth.
- For stampedes: request coalescing, single-flight refresh, TTL jitter, or stale-while-revalidate when appropriate; note SWR is unsuitable for some security-sensitive or correctness-critical reads.
- Be honest about invalidation races and cache-coherence limits.`;

export const BILLING_IDEMPOTENCY_GUIDANCE = `Recurring billing / subscription idempotency (when relevant):
- Scope idempotency keys to the logical operation (one payment attempt), not blindly to the whole subscription forever.
- Reuse the same provider-supported key for retries of the same attempt; use a distinct key for a new billing cycle or distinct charge.
- Distinguish a new cycle from a retry of an existing attempt; include webhook event deduplication, state transitions, uncertain outcomes, and reconciliation.
- Local DB transactions do not atomically include external provider charges. Never create a new charge for an uncertain attempt without checking or safely resolving the original.`;

/**
 * Topic-specific accuracy blocks — only when the question clearly needs them.
 */
export function buildTopicAccuracyGuidance(questionText: string): string[] {
  const q = questionText.trim();
  if (!q) {
    return [];
  }
  const blocks: string[] = [];
  if (MULTI_REGION_HINT.test(q)) {
    blocks.push(MULTI_REGION_ACCURACY_GUIDANCE);
  }
  if (LATENCY_HINT.test(q)) {
    blocks.push(LATENCY_INVESTIGATION_GUIDANCE);
  }
  if (EVENT_PROCESSING_HINT.test(q)) {
    blocks.push(EVENT_PROCESSING_ACCURACY_GUIDANCE);
  }
  if (CACHE_HINT.test(q)) {
    blocks.push(CACHE_ACCURACY_GUIDANCE);
  }
  if (BILLING_HINT.test(q) || (/\bpayment\b/i.test(q) && /\b(month|cycle|renew|subscri)/i.test(q))) {
    blocks.push(BILLING_IDEMPOTENCY_GUIDANCE);
  }
  return blocks;
}

/**
 * Per-request accuracy guidance. Skipped for simple non-technical prompts.
 */
export function buildTechnicalAccuracyGuidance(
  depth: AnswerDepthTier,
  questionText: string,
): string | null {
  const q = questionText.trim();
  if (!q) {
    return null;
  }
  const topicBlocks = buildTopicAccuracyGuidance(q);
  const technical = TECHNICAL_TOPIC_HINT.test(q) || topicBlocks.length > 0;
  if (depth === 'simple' && !technical) {
    return null;
  }
  if (depth === 'explanatory' && !technical && q.split(/\s+/).length < 12) {
    return null;
  }

  const lines = [TECHNICAL_ACCURACY_POLICY, ...topicBlocks];

  if (FOLLOW_UP_HINT.test(q) || depth === 'complex') {
    lines.push(
      'Follow-up / depth: answer the current question; if recent context already covered the basics, add the newly requested concrete detail instead of restarting the full explanation or repeating earlier points verbatim. Do not carry incorrect prior assumptions forward uncritically.',
    );
  }

  if (depth === 'complex' || technical) {
    lines.push(
      'Spoken technical delivery: lead with the main idea in the first sentence; explain main design → why it works → key trade-off/failure case; use natural first-person phrasing when it fits an interview ("I\'d start by…", "I\'d use…") without inventing personal project history; prefer cause-and-effect over pattern lists; avoid formulaic openers like "A robust system requires", "To ensure", "Additionally", or "This comprehensive approach"; do not end by restating the opening in a generic conclusion.',
    );
  }

  return lines.join('\n');
}
