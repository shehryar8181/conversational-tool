/**
 * M33 — Language Barrier Assistance: provider-neutral translation + suggested-reply contracts.
 * Distinct from M17 answer generation. Original transcript text is never mutated here.
 */

export type TranslationFormality = 'neutral' | 'formal' | 'informal';

export interface TranslationRequest {
  readonly requestId: string;
  /** Exact finalized transcript text (untrusted). */
  readonly sourceText: string;
  /** Optional source-language hint from M32 metadata (`auto`/null = unspecified). */
  readonly sourceLanguage?: string | null;
  /** Required comprehension / target language (concrete tag or label). */
  readonly targetLanguage: string;
  readonly formality?: TranslationFormality;
  readonly abortSignal?: AbortSignal;
}

export interface TranslationResult {
  readonly translationId: string;
  readonly requestId: string;
  readonly originalText: string;
  readonly translatedText: string;
  readonly sourceLanguage: string | null;
  readonly targetLanguage: string;
  /** Brief note only when ambiguity materially affects meaning; otherwise null. */
  readonly ambiguityNote: string | null;
  readonly status: 'completed' | 'skipped_same_language';
}

export interface LanguageBarrierSuggestReplyRequest {
  readonly requestId: string;
  readonly originalUtterance: string;
  readonly translatedUtterance?: string | null;
  /** Explicit user instruction (required). */
  readonly userInstruction: string;
  /** Language for the suggested reply text. */
  readonly replyLanguage: string;
  /** Optional language for a short explanation of the suggestion. */
  readonly explanationLanguage?: string | null;
  readonly abortSignal?: AbortSignal;
}

export interface LanguageBarrierSuggestReplyResult {
  readonly suggestionId: string;
  readonly requestId: string;
  readonly replyText: string;
  readonly explanationText: string | null;
  readonly replyLanguage: string;
  readonly status: 'completed';
}

export interface TranslationEngine {
  translate(request: TranslationRequest): Promise<TranslationResult>;
  suggestReply(
    request: LanguageBarrierSuggestReplyRequest,
  ): Promise<LanguageBarrierSuggestReplyResult>;
}
