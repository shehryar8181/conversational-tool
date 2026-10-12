export const LANGUAGE_BARRIER_ERROR_CODES = [
  'invalid_request',
  'unsupported_pair',
  'unauthorized',
  'provider_unavailable',
  'quota_exceeded',
  'timeout',
  'canceled',
  'failed',
  'busy',
  'stale',
] as const;
export type LanguageBarrierErrorCode = (typeof LANGUAGE_BARRIER_ERROR_CODES)[number];

export type LanguageBarrierUiPhase =
  | 'idle'
  | 'active'
  | 'paused'
  | 'translating'
  | 'suggesting'
  | 'error';

export interface LanguageBarrierTranslateRequest {
  readonly requestId: string;
  readonly sourceText: string;
  readonly sourceLanguage?: string | null;
  readonly targetLanguage: string;
  readonly formality?: 'neutral' | 'formal' | 'informal';
  readonly conversationSessionId?: string;
  readonly sourceSegmentId?: string;
}

export interface LanguageBarrierTranslateResult {
  readonly ok: boolean;
  readonly requestId?: string;
  readonly translationId?: string;
  readonly originalText?: string;
  readonly translatedText?: string;
  readonly sourceLanguage?: string | null;
  readonly targetLanguage?: string;
  readonly ambiguityNote?: string | null;
  readonly status?: 'completed' | 'skipped_same_language';
  readonly message?: string;
  readonly code?: LanguageBarrierErrorCode;
}

export interface LanguageBarrierSuggestReplyRequest {
  readonly requestId: string;
  readonly originalUtterance: string;
  readonly translatedUtterance?: string | null;
  readonly userInstruction: string;
  readonly replyLanguage: string;
  readonly explanationLanguage?: string | null;
  readonly conversationSessionId?: string;
  readonly sourceSegmentId?: string;
}

export interface LanguageBarrierSuggestReplyResult {
  readonly ok: boolean;
  readonly requestId?: string;
  readonly suggestionId?: string;
  readonly replyText?: string;
  readonly explanationText?: string | null;
  readonly replyLanguage?: string;
  readonly message?: string;
  readonly code?: LanguageBarrierErrorCode;
}

export interface LanguageBarrierTranslationEntry {
  readonly segmentId: string;
  readonly requestId: string;
  readonly originalText: string;
  readonly translatedText: string | null;
  readonly sourceLanguage: string | null;
  readonly targetLanguage: string;
  readonly ambiguityNote: string | null;
  readonly status: 'pending' | 'completed' | 'skipped_same_language' | 'failed';
  readonly errorMessage: string | null;
  readonly createdAt: number;
}

export interface LanguageBarrierSuggestedReply {
  readonly suggestionId: string;
  readonly requestId: string;
  readonly segmentId: string | null;
  readonly replyText: string;
  readonly explanationText: string | null;
  readonly replyLanguage: string;
  readonly createdAt: number;
}

export interface DesktopLanguageBarrierSnapshot {
  /** Persisted preference: feature enabled by user. Does not auto-enable after restart unless saved. */
  readonly enabled: boolean;
  /** Transient: pause automatic translation while remaining enabled. */
  readonly paused: boolean;
  readonly phase: LanguageBarrierUiPhase;
  /** Expected speaker / incoming language (may mirror M32 inputLanguage). */
  readonly sourceLanguage: string;
  /** Language for comprehension / translations. */
  readonly comprehensionLanguage: string;
  /** Language for suggested replies. */
  readonly replyLanguage: string;
  readonly translations: readonly LanguageBarrierTranslationEntry[];
  readonly suggestedReply: LanguageBarrierSuggestedReply | null;
  readonly pendingSegmentId: string | null;
  readonly errorMessage: string | null;
  readonly errorCode: LanguageBarrierErrorCode | null;
  readonly conversationSessionId: string | null;
}

export const INITIAL_LANGUAGE_BARRIER_SNAPSHOT: DesktopLanguageBarrierSnapshot = {
  enabled: false,
  paused: false,
  phase: 'idle',
  sourceLanguage: 'auto',
  comprehensionLanguage: 'en',
  replyLanguage: 'en',
  translations: [],
  suggestedReply: null,
  pendingSegmentId: null,
  errorMessage: null,
  errorCode: null,
  conversationSessionId: null,
};
