/**
 * M35 — Client / Business Conversation Mode policy.
 * Deterministic business-intent recognition + client-facing communication guidance.
 * No extra model call; M15 remains authoritative for eligibility.
 * Does not implement CRM, invoicing, contracts, messaging, or M36 resume intelligence.
 */

export {
  CLIENT_CLARIFY_REQUIREMENTS_INSTRUCTION,
  CLIENT_FOLLOW_UP_DRAFT_INSTRUCTION,
} from '@project/realtime';

export type ClientBusinessRequestShape =
  | 'requirements_discovery'
  | 'value_explanation'
  | 'proposal'
  | 'objection'
  | 'complaint'
  | 'pricing_unknown'
  | 'expectation_management'
  | 'status_update'
  | 'technical_for_client'
  | 'follow_up'
  | 'suggested_reply'
  | 'general_client';

const REQUIREMENTS_RE =
  /\b(requirements?|clarif\w*|what (do|does) (they|the client) (need|want)|discovery|acceptance criteria|scope (of work|creep)|missing (details?|info)|ask (them|the client))\b/i;

const VALUE_RE =
  /\b(value proposition|why (choose|us|this)|benefits?|how (does|can|our) .+ (help|helps|solve)|explain (how |our |the )?(product|service|offering|onboarding)?)\b/i;

const PROPOSAL_RE =
  /\b(proposal|pitch|offer (them|this)|scope of work|statement of work|how (should|do) i propose)\b/i;

const OBJECTION_RE =
  /\b(objection|too expensive|price( is|'s) (too )?(high|much)|pushback|they (doubt|don'?t believe|are comparing)|counter(-| )?offer|negotiate|discount|why (should|would) (they|we) (pay|choose))\b/i;

const COMPLAINT_RE =
  /\b(complaint|unhappy|dissatisfied|frustrated|angry (client|customer)|issue with|not (working|delivered)|refund|escalate|service (recovery|issue))\b/i;

const PRICING_RE =
  /\b(price|pricing|cost|quote|fee|rate|discount|how much)\b/i;

const EXPECTATION_RE =
  /\b(set expectations?|manage expectations?|delay\w*|will be late|cannot commit|scope change|boundary|we can('|no)?t promise)\b/i;

const STATUS_RE =
  /\b(status update|progress (update|report)|deliverable|next steps?|blocker|dependency|what (should|do) i (tell|say) (them|the client) about (progress|status|delay))\b/i;

const TECH_CLIENT_RE =
  /\b(explain (this |the )?(technical|tech|encryption|trade-?off)|(?:in )?(simple|business|non-technical)(?:\s+\w+)?\s+(terms|language)|client-facing (tech|technical)|simplify (the )?(jargon|explanation))\b/i;

const FOLLOW_UP_RE =
  /\b(follow[- ]?up (email|message|note|draft)|draft (a |an )?(email|message|follow[- ]?up)|recap (for|to) (the )?client|after (the |our )?call)\b/i;

const SUGGESTED_REPLY_RE =
  /\b(how (should|do) i (respond|reply|answer)|what (should|can) i say|help me (respond|reply)|suggest (a |my )?(reply|response|wording)|draft (a |my )?response)\b/i;

/** True when the ask is about requirements discovery / clarification. */
export function isClientRequirementsRequest(questionText: string): boolean {
  const q = questionText.trim();
  return Boolean(q) && REQUIREMENTS_RE.test(q);
}

export function isClientPricingSensitiveAsk(questionText: string): boolean {
  const q = questionText.trim();
  return Boolean(q) && PRICING_RE.test(q);
}

export function classifyClientBusinessRequestShape(
  questionText: string,
): ClientBusinessRequestShape | null {
  const q = questionText.trim();
  if (!q) {
    return null;
  }
  if (COMPLAINT_RE.test(q)) {
    return 'complaint';
  }
  if (OBJECTION_RE.test(q)) {
    return 'objection';
  }
  if (FOLLOW_UP_RE.test(q)) {
    return 'follow_up';
  }
  if (REQUIREMENTS_RE.test(q)) {
    return 'requirements_discovery';
  }
  if (PROPOSAL_RE.test(q)) {
    return 'proposal';
  }
  if (EXPECTATION_RE.test(q)) {
    return 'expectation_management';
  }
  if (TECH_CLIENT_RE.test(q)) {
    return 'technical_for_client';
  }
  if (VALUE_RE.test(q)) {
    return 'value_explanation';
  }
  if (STATUS_RE.test(q)) {
    return 'status_update';
  }
  if (PRICING_RE.test(q)) {
    return 'pricing_unknown';
  }
  if (SUGGESTED_REPLY_RE.test(q)) {
    return 'suggested_reply';
  }
  return 'general_client';
}

export function isClientBusinessRelevantRequest(questionText: string): boolean {
  const q = questionText.trim();
  if (!q) {
    return false;
  }
  return q.length >= 8;
}

function shapeGuidance(shape: ClientBusinessRequestShape): string {
  switch (shape) {
    case 'requirements_discovery':
      return 'Shape hint: requirements discovery — ask one or two focused clarifications first; distinguish explicit requirements from assumptions; do not invent budget, deadline, stack, or success criteria.';
    case 'value_explanation':
      return 'Shape hint: value explanation — connect supplied capabilities to the stated need; do not invent benefits, metrics, case studies, or guarantees.';
    case 'proposal':
      return 'Shape hint: proposal wording — keep scope, assumptions, and unknowns explicit; do not invent pricing, SLAs, or contractual terms.';
    case 'objection':
      return 'Shape hint: objection handling — acknowledge the concern, clarify if needed, explain trade-offs from known facts; no deceptive pressure, fake scarcity, or invented discounts.';
    case 'complaint':
      return 'Shape hint: customer concern — acknowledge the issue calmly; separate verified facts from unknowns; no unverified fault admissions, refund/ticket/fix claims, or fabricated timelines.';
    case 'pricing_unknown':
      return 'Shape hint: pricing/commercial ask — do not invent prices, discounts, or approval authority; propose checking the correct figure or ask the smallest useful clarification.';
    case 'expectation_management':
      return 'Shape hint: expectations — be honest about constraints and unknowns; do not invent causes of delay or new delivery dates.';
    case 'status_update':
      return 'Shape hint: status/next steps — use only supplied progress facts; distinguish completed vs planned work; no fabricated deliverables.';
    case 'technical_for_client':
      return 'Shape hint: client-facing technical explanation — accurate, accessible language; preserve material limitations; no unverified performance/security/compatibility guarantees.';
    case 'follow_up':
      return 'Shape hint: follow-up draft — produce draft wording only; never claim the message was sent; include only supported facts and commitments.';
    case 'suggested_reply':
      return 'Shape hint: suggested reply — usable wording first; keep it distinct from a translation and from something already said.';
    default:
      return 'Shape hint: general client/business — answer the actual ask concisely and professionally without forcing a sales or negotiation template.';
  }
}

/**
 * Prompt guidance for M17 when client_call mode is active.
 */
export function buildClientBusinessModeGuidance(options: {
  readonly questionText: string;
}): string | null {
  const q = options.questionText.trim();
  if (!q) {
    return null;
  }

  const shape = classifyClientBusinessRequestShape(q) ?? 'general_client';
  const pricingSensitive = isClientPricingSensitiveAsk(q);

  return [
    'Client / Business Conversation Mode policy (M35):',
    'Help the user communicate with clients, customers, prospects, or stakeholders using only available finalized transcript context and the current ask.',
    'This is client-facing business communication — not Meeting Mode notes, not an interview STAR answer, and not coding/debugging/system-design problem solving.',
    'Lead with usable wording when the user asks what to say. Keep live replies concise; add structure only when useful.',
    'Focus on the client’s stated need, concern, or objective. Ask focused clarifications when critical requirements are missing — prefer one or two questions over a long checklist.',
    'Distinguish explicit requirements from assumptions and unresolved questions. Distinguish proposals from confirmed decisions and commitments.',
    'Never invent company capabilities, pricing, discounts, availability, delivery dates, SLAs, credentials, case studies, testimonials, metrics, or contractual terms.',
    'Never invent the user’s progress, authority, approvals, completed work, or personal client relationships. Use short placeholders when a personal/business fact is needed but unknown and set requiresPersonalization=true.',
    'Acknowledge legitimate concerns without unverified fault admissions, refunds, guarantees, or claims that an issue is already fixed.',
    'Objection handling must be respectful and grounded — no manipulative pressure, fabricated competitor claims, false urgency, or unauthorized concessions.',
    'Suggested wording is a draft for the user to review — never claim it was said, sent, signed, or agreed. Do not send messages, create CRM/tasks, invoices, or contracts.',
    'Preserve commercial terms, amounts, currencies, dates, names, and qualifiers accurately. Do not change meaning when simplifying language.',
    pricingSensitive
      ? 'This ask appears pricing/commercial-sensitive: if no authorized price/discount is in context, do not invent one — clarify or use carefully qualified wording.'
      : 'If a commercial claim cannot be supported by context, ask for the missing fact or qualify the response.',
    'Technical explanations for clients must stay accurate and disclose material limitations; do not invent architecture, performance, or security guarantees.',
    shapeGuidance(shape),
  ].join('\n');
}
