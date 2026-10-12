/**
 * M34 — Meeting Mode policy.
 * Deterministic meeting-intent recognition + collaborative response / notes guidance.
 * No extra model call; M15 remains authoritative for eligibility.
 * Does not implement M35 client/business workflows, conferencing, TTS, or task systems.
 */

export {
  MEETING_ACTION_ITEMS_INSTRUCTION,
  MEETING_SUMMARY_INSTRUCTION,
} from '@project/realtime';

export type MeetingRequestShape =
  | 'summary'
  | 'action_items'
  | 'decisions'
  | 'progress_update'
  | 'blocker'
  | 'clarification'
  | 'explanation'
  | 'contribution'
  | 'follow_up_question'
  | 'suggested_reply'
  | 'general_meeting';

const SUMMARY_RE =
  /\b(summariz\w*|recap|rundown|key (points|takeaways)|what (have we|did we) (discuss|cover|decide)|meeting notes|brief (overview|summary))\b/i;

const ACTION_ITEMS_RE =
  /\b(action items?|follow[- ]?ups?|todos?|to-dos?|who (is|was) (doing|responsible|owning)|assigned to|owners? and deadlines?|extract (the )?(actions|tasks))\b/i;

const DECISIONS_RE =
  /\b(what decisions?\b|decisions? (made|we (made|agreed))|what (did|have) we (decide|agree)|confirmed decisions?|agreed (to|that))\b/i;

const PROGRESS_RE =
  /\b(progress|status update|what (i'?ve|we'?ve|i have) (done|been doing)|standup|stand-up|what (am i|should i) (say|report) (about )?(my |our )?(work|progress))\b/i;

const BLOCKER_RE =
  /\b(blocker|blocked|blocking|risk|dependency|impediment|stuck on|waiting on)\b/i;

const CLARIFY_RE =
  /\b(clarif\w*|can you (explain|expand)|what (do|did) (you|they) mean|rephrase|in (simpler|other) words)\b/i;

const EXPLAIN_RE =
  /\b(explain|how does .+ work|what is .+|help me understand|break (this|it) down)\b/i;

const CONTRIBUTE_RE =
  /\b(suggest(ion)?|propose|idea|how (should|can) i (contribute|respond|reply|weigh in)|what (could|should) i say|draft (a |my )?response)\b/i;

const FOLLOW_UP_RE =
  /\b(follow[- ]?up question|what (should|could) i ask|good question to ask|probe (further|deeper))\b/i;

const SUGGESTED_REPLY_RE =
  /\b(how (should|do) i (respond|reply|answer)|help me (respond|reply)|suggest (a |my )?(reply|response|wording))\b/i;

/** True when the user is explicitly asking for notes/summary/action extraction. */
export function isMeetingNotesRequest(questionText: string): boolean {
  const q = questionText.trim();
  if (!q) {
    return false;
  }
  return SUMMARY_RE.test(q) || ACTION_ITEMS_RE.test(q) || DECISIONS_RE.test(q);
}

/**
 * Deterministic check: is this a meeting-participation or meeting-notes ask?
 * Used when conversationMode is meeting. Broad enough for collaborative turns;
 * returns false for empty input only — meeting mode may still guide ordinary asks.
 */
export function isMeetingRelevantRequest(questionText: string): boolean {
  const q = questionText.trim();
  if (!q) {
    return false;
  }
  if (isMeetingNotesRequest(q)) {
    return true;
  }
  if (
    PROGRESS_RE.test(q) ||
    BLOCKER_RE.test(q) ||
    CLARIFY_RE.test(q) ||
    EXPLAIN_RE.test(q) ||
    CONTRIBUTE_RE.test(q) ||
    FOLLOW_UP_RE.test(q) ||
    SUGGESTED_REPLY_RE.test(q)
  ) {
    return true;
  }
  // Any non-empty ask in meeting mode can receive collaborative guidance.
  return q.length >= 8;
}

export function classifyMeetingRequestShape(questionText: string): MeetingRequestShape | null {
  const q = questionText.trim();
  if (!q) {
    return null;
  }
  if (ACTION_ITEMS_RE.test(q)) {
    return 'action_items';
  }
  if (DECISIONS_RE.test(q)) {
    return 'decisions';
  }
  if (SUMMARY_RE.test(q)) {
    return 'summary';
  }
  if (SUGGESTED_REPLY_RE.test(q)) {
    return 'suggested_reply';
  }
  if (FOLLOW_UP_RE.test(q)) {
    return 'follow_up_question';
  }
  if (PROGRESS_RE.test(q)) {
    return 'progress_update';
  }
  if (BLOCKER_RE.test(q)) {
    return 'blocker';
  }
  if (CLARIFY_RE.test(q)) {
    return 'clarification';
  }
  if (EXPLAIN_RE.test(q)) {
    return 'explanation';
  }
  if (CONTRIBUTE_RE.test(q)) {
    return 'contribution';
  }
  return 'general_meeting';
}

function shapeGuidance(shape: MeetingRequestShape): string {
  switch (shape) {
    case 'summary':
      return 'Shape hint: meeting summary — concise recap of available context only; separate decisions / proposals / open questions / action items; disclose incompleteness when only a bounded portion is available.';
    case 'action_items':
      return 'Shape hint: action items — list only explicitly supported follow-ups; never invent owners or deadlines; say when none are identified.';
    case 'decisions':
      return 'Shape hint: decisions — report only clearly confirmed decisions; do not convert proposals or silence into agreement.';
    case 'progress_update':
      return 'Shape hint: progress update — concise status wording; use only facts the user supplied or that appear in the transcript; use placeholders for unknown personal work details.';
    case 'blocker':
      return 'Shape hint: blockers/risks — state constraints clearly and constructively without inventing commitments or blame.';
    case 'clarification':
      return 'Shape hint: clarification — restate the point simply; preserve meaning; do not invent speaker intent.';
    case 'explanation':
      return 'Shape hint: explanation — accessible, accurate explanation of the topic under discussion; keep it speakable in a meeting.';
    case 'contribution':
      return 'Shape hint: contribution — suggest a clear, respectful idea relevant to the current topic; label it as suggested wording.';
    case 'follow_up_question':
      return 'Shape hint: follow-up question — propose one or two thoughtful questions grounded in the discussion; do not invent facts to ask about.';
    case 'suggested_reply':
      return 'Shape hint: suggested reply — draft natural wording the user may say; keep it distinct from a translation or from something already said.';
    default:
      return 'Shape hint: general meeting — answer the actual ask concisely for live use; do not force a summary or action-item list.';
  }
}

/**
 * Prompt guidance for M17 when meeting mode is active.
 * Always returns guidance for non-empty questions in meeting mode (collaborative defaults).
 */
export function buildMeetingModeGuidance(options: {
  readonly questionText: string;
}): string | null {
  const q = options.questionText.trim();
  if (!q) {
    return null;
  }

  const shape = classifyMeetingRequestShape(q) ?? 'general_meeting';
  const notesMode = isMeetingNotesRequest(q);

  return [
    'Meeting mode policy (M34):',
    'Help the user participate in a collaborative meeting using only available finalized transcript context and the current ask.',
    'Treat this as an evolving discussion, not an interview. Do NOT apply STAR, coding templates, system-design templates, or debugging templates.',
    'Lead with a clear first sentence. Keep routine replies brief enough for live use; add detail only when asked or needed for accuracy.',
    'Use relevant recent context for follow-ups; do not merge unrelated earlier topics. Do not invent meeting roles, speaker identities, org processes, or prior decisions absent from context.',
    'If speaker attribution is unavailable, use neutral wording such as "the discussion" — never invent names, gender, or authority.',
    'Distinguish proposals from confirmed decisions, and possible next steps from committed actions. Do not treat silence or ambiguity as agreement.',
    'Never invent the user’s progress, deliverables, metrics, approvals, deadlines, or personal commitments. Use short placeholders when a personal fact is needed but unknown and set requiresPersonalization=true.',
    'Suggested wording is for the user to review — never claim they already said or agreed to it. Do not send, speak, or transmit replies.',
    notesMode
      ? 'This ask requests meeting notes from available context only. If the available transcript is incomplete or empty of clear decisions/actions, state that limitation instead of inventing content. Do not claim the entire meeting was covered when only a bounded portion is available.'
      : 'Do not force a full summary or action-item list into an ordinary conversational answer.',
    'Ambiguity: state a necessary assumption or ask a brief clarifying question when it materially affects the reply.',
    'Stay natural and constructive — no generic corporate padding, unsupported promises, or repetitive coaching closers.',
    shapeGuidance(shape),
  ].join('\n');
}
