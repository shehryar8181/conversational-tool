import { randomUUID } from 'node:crypto';

import type {
  LanguageBarrierSuggestReplyRequest,
  LanguageBarrierSuggestReplyResult,
  TranslationEngine,
  TranslationRequest,
  TranslationResult,
} from './types.js';
import { sameLanguagePrimary } from './language-pair.js';

/**
 * Deterministic translation engine for unit/integration tests.
 */
export class FakeTranslationEngine implements TranslationEngine {
  failWith: Error | null = null;
  lastTranslateRequest: TranslationRequest | null = null;
  lastSuggestRequest: LanguageBarrierSuggestReplyRequest | null = null;
  translatedTextOverride: string | null = null;
  replyTextOverride: string | null = null;

  async translate(request: TranslationRequest): Promise<TranslationResult> {
    this.lastTranslateRequest = request;
    if (this.failWith) {
      throw this.failWith;
    }
    const source = request.sourceText.trim();
    if (sameLanguagePrimary(request.sourceLanguage, request.targetLanguage)) {
      return {
        translationId: randomUUID(),
        requestId: request.requestId,
        originalText: source,
        translatedText: source,
        sourceLanguage: request.sourceLanguage?.trim() || null,
        targetLanguage: request.targetLanguage.trim(),
        ambiguityNote: null,
        status: 'skipped_same_language',
      };
    }
    return {
      translationId: randomUUID(),
      requestId: request.requestId,
      originalText: source,
      translatedText: this.translatedTextOverride ?? `[${request.targetLanguage}] ${source}`,
      sourceLanguage: request.sourceLanguage?.trim() || null,
      targetLanguage: request.targetLanguage.trim(),
      ambiguityNote: null,
      status: 'completed',
    };
  }

  async suggestReply(
    request: LanguageBarrierSuggestReplyRequest,
  ): Promise<LanguageBarrierSuggestReplyResult> {
    this.lastSuggestRequest = request;
    if (this.failWith) {
      throw this.failWith;
    }
    return {
      suggestionId: randomUUID(),
      requestId: request.requestId,
      replyText:
        this.replyTextOverride ??
        `[${request.replyLanguage}] Suggested reply for: ${request.userInstruction.trim()}`,
      explanationText: request.explanationLanguage
        ? `Explanation in ${request.explanationLanguage}`
        : null,
      replyLanguage: request.replyLanguage.trim(),
      status: 'completed',
    };
  }
}
