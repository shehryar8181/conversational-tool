/**
 * M22 — System Design Mode policy.
 * Deterministic design-question recognition + architecture reasoning guidance.
 * No extra model call; M15 remains authoritative for eligibility.
 * Does not implement M23 coding, M24 debugging, or screen/vision workflows.
 */

import { isBehavioralQuestion } from './behavioral-interview-policy.js';
import {
  inferTechnicalInterviewLevel,
  type TechnicalInterviewLevel,
  type TechnicalProfileContextView,
} from './technical-interview-policy.js';

export type SystemDesignShape =
  | 'open_design'
  | 'comparison'
  | 'capacity'
  | 'improvement'
  | 'focused_component'
  | 'general_design';

const DESIGN_CUE_RE =
  /\b(design (a|an|the)|how would you (design|build|architect|scale)|architect(?:ure)?|system design|high[- ]level design|hld|scale (this|a|an|the)|capacity estimat|back[- ]of[- ]the[- ]envelope|bottleneck|trade[- ]?offs? for (this|the) (system|design)|compare (architectures?|designs?))\b/i;

const DESIGN_SYSTEM_RE =
  /\b(url shortener|rate limi\w*|chat|messaging|notification|file storage|video stream\w*|autocomplete|news feed|ticket booking|payment|distributed cache|logging|monitoring|job queue|web crawler|ride[- ]?shar\w*|feed|upload service|search service)\b/i;

const COMPARISON_RE =
  /\b(compare|versus|\bvs\.?\b|difference between|availability and consistency|consistency vs|sql vs|strong vs eventual)\b/i;
const CAPACITY_RE =
  /\b(estimat\w*|capacity|qps|requests? per (second|day)|storage growth|throughput|how many|back[- ]of[- ]the[- ]envelope|rps)\b/i;
const IMPROVEMENT_RE =
  /\b(improve|bottleneck|scale (this|it)|make .+ (faster|more scalable|more reliable)|evolve|optimize the (system|architecture))\b/i;
const FOCUSED_RE =
  /\b(rate limi\w*|cache|queue|shard\w*|partition\w*|load balanc\w*|cdn|replication|failover)\b/i;

/**
 * Deterministic check: does this ask for architectural / system-design reasoning?
 * Used only when conversationMode is system_design.
 */
export function isSystemDesignQuestion(questionText: string): boolean {
  const q = questionText.trim();
  if (!q) {
    return false;
  }
  if (isBehavioralQuestion(q) && !DESIGN_CUE_RE.test(q) && !DESIGN_SYSTEM_RE.test(q)) {
    return false;
  }
  if (DESIGN_CUE_RE.test(q) || DESIGN_SYSTEM_RE.test(q)) {
    return true;
  }
  // Capacity / improvement / architecture-comparison follow-ups without "design a …".
  if (CAPACITY_RE.test(q)) {
    return true;
  }
  if (
    IMPROVEMENT_RE.test(q) &&
    /\b(architect|system|scale|bottleneck|latency|throughput)\b/i.test(q)
  ) {
    return true;
  }
  if (COMPARISON_RE.test(q) && /\b(architect|design|consistency|availability)\b/i.test(q)) {
    return true;
  }
  // Growth / architecture-behavior follow-ups common in design interviews.
  if (
    /\b(as (traffic|storage|load|scale|users?) (grows?|increases?)|geographic(al)? distribution|multi[- ]region)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  return false;
}

export function classifySystemDesignShape(questionText: string): SystemDesignShape | null {
  if (!isSystemDesignQuestion(questionText)) {
    return null;
  }
  if (COMPARISON_RE.test(questionText)) {
    return 'comparison';
  }
  if (CAPACITY_RE.test(questionText) && !DESIGN_CUE_RE.test(questionText)) {
    return 'capacity';
  }
  if (CAPACITY_RE.test(questionText) && DESIGN_CUE_RE.test(questionText)) {
    // Design + capacity: treat as open design with capacity emphasis via guidance.
    return 'open_design';
  }
  if (IMPROVEMENT_RE.test(questionText)) {
    return 'improvement';
  }
  if (DESIGN_CUE_RE.test(questionText) || DESIGN_SYSTEM_RE.test(questionText)) {
    if (FOCUSED_RE.test(questionText) && /\b(design|build|architect)\b/i.test(questionText)) {
      // e.g. "Design a rate limiter" — focused component with full design concerns.
      return 'focused_component';
    }
    return 'open_design';
  }
  return 'general_design';
}

function levelGuidance(level: TechnicalInterviewLevel): string {
  switch (level) {
    case 'junior':
      return 'Level calibration (from user-provided role context only): junior — clear requirements, a simple coherent architecture, main data flows, and one central trade-off. Avoid inventing senior-level war stories.';
    case 'mid':
      return 'Level calibration (from user-provided role context only): mid-level — architecture, data model, scaling bottlenecks, and reliability basics with explicit assumptions.';
    case 'senior':
      return 'Level calibration (from user-provided role context only): senior — deeper consistency/failure analysis, operational concerns, and justified alternatives. Stay experience-independent unless authorized profile facts support a personal claim.';
    case 'staff':
      return 'Level calibration (from user-provided role context only): staff — competing approaches, cross-system implications, and defensible long-term evolution. Do not invent production incidents.';
    default:
      return 'Level calibration: unspecified — match depth to problem complexity and response style; do not invent seniority or stack proficiency.';
  }
}

function shapeGuidance(shape: SystemDesignShape): string {
  switch (shape) {
    case 'comparison':
      return 'Shape hint: architecture comparison — contrast approaches against stated requirements (consistency, availability, latency, cost); justify a preference and name limitations.';
    case 'capacity':
      return 'Shape hint: capacity estimation — state assumptions and units, show transparent arithmetic, distinguish average vs peak, and avoid false precision or invented traffic as known fact.';
    case 'improvement':
      return 'Shape hint: improvement — start from the stated constraints/bottlenecks; do not redesign from scratch without justification.';
    case 'focused_component':
      return 'Shape hint: focused component design — center the answer on the named component (e.g. rate limiter, cache, queue) while still covering APIs, state, consistency, failure, and scale where material.';
    case 'open_design':
      return 'Shape hint: open-ended design — clarify scope/assumptions, requirements, high-level architecture, key flows, storage, scale, reliability, security proportionate to the problem, trade-offs, and a short synthesis.';
    default:
      return 'Shape hint: general design — apply reusable architecture reasoning; adapt structure to the question rather than forcing a fixed template.';
  }
}

/**
 * Prompt guidance for M17 when system_design mode is active.
 * Returns null when the question should keep ordinary non-design answer behavior.
 */
export function buildSystemDesignGuidance(options: {
  readonly questionText: string;
  readonly profileContext?: TechnicalProfileContextView | null;
}): string | null {
  const q = options.questionText.trim();
  if (!q) {
    return null;
  }

  if (isBehavioralQuestion(q) && !isSystemDesignQuestion(q)) {
    return [
      'System design policy (M22):',
      'This question asks for a personal past experience rather than a system design.',
      'Do NOT invent employers, projects, metrics, or autobiographical anecdotes.',
      'Do NOT apply Behavioral STAR storytelling here — that belongs to behavioral_interview mode.',
      'Do NOT force a full architecture design. Answer honestly without fabricating personal experience.',
    ].join('\n');
  }

  if (!isSystemDesignQuestion(q)) {
    return null;
  }

  const shape = classifySystemDesignShape(q) ?? 'general_design';
  const level = inferTechnicalInterviewLevel(options.profileContext ?? null);

  return [
    'System design policy (M22):',
    'Answer as a competent engineer explaining a coherent architecture in a spoken interview — not a buzzword list of technologies.',
    'Identify the system, functional requirements, and material non-functional requirements (availability, latency, consistency, durability, throughput, privacy, cost) when relevant.',
    'Distinguish interviewer-supplied requirements from assumptions you introduce. State a small number of material assumptions; ask for clarification only when a missing requirement would fundamentally change the architecture.',
    'Present a connected high-level design: entry points, APIs/gateway, auth boundaries, core services, storage, caching, async/queues, specialized stores, integrations, and observability — but only components justified by the requirements.',
    'Explain what each major component does, why it exists, and how it interacts. Do not default to microservices; choose modular monolith, few services, or more distribution based on the problem.',
    'For important operations, explain request/data flows, sync vs async paths, where durable state is written, and acknowledgment/completion semantics when they affect correctness.',
    'Describe entities, key APIs/events, partitioning keys, uniqueness/indexes, consistency/transactions, and idempotency/ordering only at the level needed to understand the design.',
    'Address scale and bottlenecks: horizontal scale, load balancing, cache effectiveness/invalidation, DB contention, sharding, replica lag, hot keys, queues/backpressure, rate limits, eventual consistency, CDN/geo only when justified. Do not claim a cache/queue/replica automatically solves a problem.',
    'Cover material reliability: SPOFs, redundancy, timeouts, retries with backoff/jitter, idempotency, DLQ/failed jobs, graceful degradation, failover trade-offs, consistency during failures. Do not promise exactly-once or perfect availability without mechanisms and limits. Distinguish local transaction boundaries from external side effects; for uncertain payments, check status or safely retry with the same idempotency key rather than issuing a new charge on timeout.',
    'When multi-region / regional outage is in scope: state availability and RTO/RPO assumptions, sync vs async replication trade-offs, write ownership (quorum/fencing/leases/primary) to prevent split-brain, and safe failover/failback — do not default to active-active writes or last-writer-wins, and do not promise zero data loss if acknowledged writes can be lost.',
    'Cover security/privacy proportionate to the problem (authn/z, isolation, secrets, transport/storage protection, abuse controls, trust boundaries) — not an exhaustive checklist.',
    'Make important trade-offs explicit: problem → chosen approach → alternatives → costs/limits. Skip unrelated comparisons.',
    'Capacity estimates when material or requested: state assumptions/units, show intermediate arithmetic, keep units consistent, distinguish average vs peak and raw vs replicated storage, quantify uncertainty, never present illustrative math as production measurement, and never invent traffic figures as known facts.',
    'Architecture representation: the desktop answer panel renders plain text (no Mermaid). When a diagram helps, include a short ASCII component/flow sketch in a fenced code block that matches the written design. Skip diagrams for simple conceptual prompts.',
    'Adapt structure to the question — do not force every answer through the full template. Compress less important detail under concise style rather than dropping requirements, core architecture, or the central trade-off.',
    'End with a brief synthesis of key decisions, the main risk/trade-off to watch, and an optional next scaling step — do not restate the entire design.',
    'Never invent requirements, benchmarks, latency targets, costs, deployed infrastructure, production results, or the user’s personal experience operating this system.',
    'Do not start a full coding-solution workflow (M23) or debugging root-cause workflow (M24).',
    shapeGuidance(shape),
    levelGuidance(level),
  ].join('\n');
}
