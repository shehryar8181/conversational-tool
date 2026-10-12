export const ASSISTANCE_CONVERSATION_MODES = [
  'general',
  'interview',
  'behavioral_interview',
  'technical_interview',
  'system_design',
  'coding',
  'debugging',
  'meeting',
  'client_call',
  'language_support',
] as const;

export type AssistanceConversationMode = (typeof ASSISTANCE_CONVERSATION_MODES)[number];

export const ASSISTANCE_RESPONSE_STYLES = ['concise', 'balanced', 'detailed'] as const;

export type AssistanceResponseStyle = (typeof ASSISTANCE_RESPONSE_STYLES)[number];

export const ASSISTANCE_TRIGGER_TYPES = [
  'question',
  'request',
  'clarification',
  'conversation_response',
  'none',
] as const;

export type AssistanceTriggerType = (typeof ASSISTANCE_TRIGGER_TYPES)[number];

export const ASSISTANCE_STATUS_PHASES = [
  'idle',
  'evaluating',
  'awaiting_continuation',
  'generating',
  'completed',
  'skipped',
  'error',
] as const;

/** How complete the latest utterance is for automatic answering. */
export const ASSISTANCE_UTTERANCE_COMPLETENESS = [
  'complete',
  'incomplete',
  'not_eligible',
  'ambiguous',
] as const;

export type AssistanceUtteranceCompleteness = (typeof ASSISTANCE_UTTERANCE_COMPLETENESS)[number];

export type AssistanceStatusPhase = (typeof ASSISTANCE_STATUS_PHASES)[number];

/** Built-in response-language preferences (plus `same` and optional custom label). */
export const ASSISTANCE_LANGUAGE_PRESETS = [
  'same',
  'en',
  'ur',
  'es',
  'fr',
  'de',
  'ar',
  'hi',
  'zh',
] as const;

export type AssistanceLanguagePreset = (typeof ASSISTANCE_LANGUAGE_PRESETS)[number];

export const ASSISTANCE_MAX_CUSTOM_LANGUAGE_LENGTH = 32;
/** Aligned with M17 answer output bound — must not silently truncate complex answers. */
export const ASSISTANCE_MAX_SUGGESTION_LENGTH = 4_000;
export const ASSISTANCE_MAX_SOURCE_SEGMENT_IDS = 16;
/** Aligned with M15/M17 question bounds so long logical questions are not UI-truncated. */
export const ASSISTANCE_MAX_SOURCE_QUESTION_LENGTH = 1_500;

/** Explicit M34 meeting-notes instruction (manual request only). */
export const MEETING_SUMMARY_INSTRUCTION =
  'Summarize the available current-meeting discussion from the finalized transcript context. Distinguish confirmed decisions from proposals and open questions. List explicitly stated action items with owners and deadlines only when the transcript supports them; mark unspecified owners/deadlines honestly. If context is incomplete, say so. Do not invent facts, agreements, or participant identities.';

/** Explicit M34 action-item extraction instruction (manual request only). */
export const MEETING_ACTION_ITEMS_INSTRUCTION =
  'From the available current-meeting finalized transcript context, extract explicitly supported action items. For each item include the action, owner (only if clearly stated), and deadline (only if clearly stated). Distinguish committed actions from proposals. If none are clearly supported, say that no explicit action items were identified. Do not invent owners, deadlines, or agreements.';

/** Explicit M35 requirements-discovery instruction (manual request only). */
export const CLIENT_CLARIFY_REQUIREMENTS_INSTRUCTION =
  'Based on the available client/business conversation transcript, help clarify requirements. Restate what is explicitly known, separate assumptions from confirmed needs, and suggest at most a few focused clarification questions covering goals, scope, constraints, timeline, and success criteria only where materially missing. Do not invent budget, deadlines, stack, or acceptance criteria. Do not create tickets or project plans.';

/** Explicit M35 follow-up draft instruction (manual request only). */
export const CLIENT_FOLLOW_UP_DRAFT_INSTRUCTION =
  'Draft a concise professional follow-up message the user could send after this client/business discussion, using only facts supported by the available transcript. Include next steps only when clearly supported. Clearly treat this as a draft — do not claim it was sent. Do not invent prices, commitments, delivery dates, approvals, or outcomes.';
