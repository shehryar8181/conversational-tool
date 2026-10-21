import { randomUUID } from 'node:crypto';

import { resolveResponseLanguagePolicy } from '@project/realtime';

import { createAnswerEngine } from '../answer/answer-service.js';
import { selectProfileContext } from '../answer/profile-context.js';
import type { AnswerEngine } from '../answer/types.js';
import { createQuestionDetectionService } from '../detection/detection-service.js';
import type { QuestionDetectionService } from '../detection/types.js';
import { isAiProviderError, type AiProviderFailureCategory } from '../provider/errors.js';
import { createTextModelProvider } from '../provider/registry.js';
import type { TextModelProvider } from '../provider/types.js';
import { createAssistanceError, isAssistanceServiceError } from './errors.js';
import { resolveSourceQuestionText, selectAssistanceContextSegments } from './logical-question.js';
import type {
  AssistanceGenerationRequest,
  AssistanceGenerationResult,
  ConversationAssistanceService,
} from './types.js';

/**
 * Detection returns a small JSON schema. Cap output tokens well below answer
 * budgets so automatic evaluation does not reserve half of maxOutputTokens (M54).
 */
export const DEFAULT_DETECTION_MAX_OUTPUT_TOKENS = 384;

export interface ConversationAssistanceServiceConfig {
  readonly textProvider: TextModelProvider;
  readonly maxOutputTokens: number;
  readonly model?: string;
  /** Optional overrides for tests. */
  readonly detectionService?: QuestionDetectionService;
  readonly answerEngine?: AnswerEngine;
  readonly detectionMaxOutputTokens?: number;
  readonly answerMaxOutputTokens?: number;
}

export interface OpenAiAssistanceServiceConfig {
  readonly apiKey: string;
  readonly model: string;
  readonly requestTimeoutMs: number;
  readonly maxOutputTokens: number;
  /** @deprecated Prefer injecting via createConversationAssistanceService + createTextModelProvider. */
  readonly client?: import('openai').default;
}

/**
 * Orchestrates M15 question detection and M17 answer generation.
 * Depends only on provider-neutral services (no OpenAI SDK types).
 */
export function createConversationAssistanceService(
  config: ConversationAssistanceServiceConfig,
): ConversationAssistanceService {
  return new ConversationAssistanceServiceImpl(config);
}

/**
 * Convenience factory that wires the OpenAI text provider for assistance.
 */
export function createOpenAiAssistanceService(
  config: OpenAiAssistanceServiceConfig,
): ConversationAssistanceService {
  const textProvider = createTextModelProvider({
    provider: 'openai',
    apiKey: config.apiKey,
    model: config.model,
    requestTimeoutMs: config.requestTimeoutMs,
    client: config.client,
  });
  return createConversationAssistanceService({
    textProvider,
    maxOutputTokens: config.maxOutputTokens,
    model: config.model,
  });
}

class ConversationAssistanceServiceImpl implements ConversationAssistanceService {
  private readonly detectionService: QuestionDetectionService;
  private readonly answerEngine: AnswerEngine;

  constructor(config: ConversationAssistanceServiceConfig) {
    const detectionTokens = Math.min(
      config.detectionMaxOutputTokens ??
        Math.max(120, Math.min(DEFAULT_DETECTION_MAX_OUTPUT_TOKENS, config.maxOutputTokens)),
      config.maxOutputTokens,
    );
    const answerTokens = config.answerMaxOutputTokens ?? config.maxOutputTokens;
    this.detectionService =
      config.detectionService ??
      createQuestionDetectionService({
        textProvider: config.textProvider,
        maxOutputTokens: detectionTokens,
      });
    this.answerEngine =
      config.answerEngine ??
      createAnswerEngine({
        textProvider: config.textProvider,
        maxOutputTokens: answerTokens,
      });
  }

  async generate(request: AssistanceGenerationRequest): Promise<AssistanceGenerationResult> {
    if (request.abortSignal?.aborted) {
      throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
    }
    if (request.segments.length === 0) {
      throw createAssistanceError('ASSISTANCE_INSUFFICIENT_CONTEXT', 'invalid_output');
    }

    try {
      const turnSegments =
        request.currentTurnSegmentIds && request.currentTurnSegmentIds.length > 0
          ? request.segments.filter((segment) =>
              request.currentTurnSegmentIds!.includes(segment.segmentId),
            )
          : [];
      // Detection evaluates the current logical turn as a unit (not older answered turns).
      const detectionSegments =
        turnSegments.length > 0
          ? turnSegments
          : request.currentTurnSegmentIds && request.currentTurnSegmentIds.length > 0
            ? request.segments.slice(-1)
            : selectAssistanceContextSegments(request.segments, undefined);
      // Answer generation may keep bounded older context for reference resolution.
      const answerSegments = selectAssistanceContextSegments(
        request.segments,
        request.currentTurnSegmentIds,
      );

      request.onPhase?.('evaluating');
      const explicitInstruction = !request.automatic
        ? request.instruction?.trim() || null
        : null;

      // Explicit meeting-notes / manual instructions skip detection for the question text
      // when provided; transcript context still feeds the answer engine.
      if (explicitInstruction) {
        if (request.abortSignal?.aborted) {
          throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
        }
        const questionId = randomUUID();
        const detectedInputLanguage = answerSegments
          .slice()
          .reverse()
          .find((segment) => segment.language)?.language;
        const languagePolicy = resolveResponseLanguagePolicy({
          questionText: explicitInstruction,
          outputLanguagePreference: request.outputLanguage,
          detectedInputLanguage,
        });
        const profileContext = selectProfileContext(
          request.profileFacts ?? null,
          explicitInstruction,
        );
        request.onPhase?.('generating');
        const answer = await this.answerEngine.generate({
          requestId: request.requestId,
          questionId,
          questionText: explicitInstruction,
          triggerType: 'conversation_response',
          conversationMode: request.conversationMode,
          responseStyle: request.responseStyle,
          outputLanguage: languagePolicy.outputLanguage,
          languageHint: languagePolicy.languageHint ?? undefined,
          segments: answerSegments,
          profileContext,
          screenContextSummary: request.screenContextSummary ?? null,
          abortSignal: request.abortSignal,
          onDelta: request.onAnswerDelta,
        });
        return {
          shouldSuggest: true,
          triggerType: 'conversation_response',
          suggestedReply: answer.answerText,
          responseLanguage:
            answer.responseLanguage ??
            (languagePolicy.outputLanguage === 'same'
              ? (languagePolicy.languageHint ?? undefined)
              : languagePolicy.outputLanguage),
          requiresPersonalization: answer.requiresPersonalization,
          questionId: answer.questionId,
          sourceQuestionText: explicitInstruction,
          answerId: answer.answerId,
          providerRequestId: answer.providerRequestId,
          utteranceCompleteness: 'complete',
        };
      }

      const detection = await this.detectionService.detect({
        requestId: request.requestId,
        automatic: request.automatic,
        conversationMode: request.conversationMode,
        responseStyle: request.responseStyle,
        outputLanguage: request.outputLanguage,
        segments: detectionSegments,
        instruction: request.instruction,
        abortSignal: request.abortSignal,
      });

      if (request.abortSignal?.aborted) {
        throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
      }

      const latest = detectionSegments[detectionSegments.length - 1]!;
      let questionText = detection.questionText.trim();
      let triggerType = detection.triggerType;
      let shouldSuggest = detection.shouldSuggest;
      const completeness = detection.utteranceCompleteness;

      const resolveQuestion = (detected: string) =>
        resolveSourceQuestionText({
          detectedQuestionText: detected,
          segments: detectionSegments,
          currentTurnSegmentIds:
            turnSegments.length > 0
              ? turnSegments.map((segment) => segment.segmentId)
              : request.currentTurnSegmentIds,
        });

      // Never answer automatic requests from incomplete / ambiguous turns.
      if (request.automatic && (completeness === 'incomplete' || completeness === 'ambiguous')) {
        const provisional = resolveQuestion(questionText);
        return {
          shouldSuggest: false,
          triggerType: 'none',
          suggestedReply: '',
          requiresPersonalization: false,
          questionId: undefined,
          sourceQuestionText: provisional.overLimit
            ? questionText || latest.text.trim()
            : provisional.questionText || questionText || latest.text.trim(),
          utteranceCompleteness: completeness,
        };
      }

      // Manual requests may still produce an answer from meaningful context
      // even when automatic evaluation would skip — but not from unfinished fragments.
      if (!shouldSuggest && !request.automatic) {
        if (completeness === 'incomplete' || completeness === 'ambiguous') {
          throw createAssistanceError('ASSISTANCE_INSUFFICIENT_CONTEXT', 'invalid_output');
        }
        questionText = latest.text.trim();
        if (!questionText) {
          throw createAssistanceError('ASSISTANCE_INSUFFICIENT_CONTEXT', 'invalid_output');
        }
        shouldSuggest = true;
        triggerType = 'conversation_response';
      }

      if (!shouldSuggest || triggerType === 'none' || !questionText) {
        return {
          shouldSuggest: false,
          triggerType: 'none',
          suggestedReply: '',
          requiresPersonalization: false,
          questionId: undefined,
          sourceQuestionText: undefined,
          utteranceCompleteness: completeness === 'complete' ? 'not_eligible' : completeness,
        };
      }

      const resolved = resolveQuestion(questionText);
      if (resolved.overLimit) {
        throw createAssistanceError('ASSISTANCE_QUESTION_TOO_LONG', 'invalid_output');
      }
      questionText = resolved.questionText || questionText;
      if (!questionText) {
        throw createAssistanceError('ASSISTANCE_INSUFFICIENT_CONTEXT', 'invalid_output');
      }

      const questionId = randomUUID();
      const detectedInputLanguage =
        detection.responseLanguage ??
        answerSegments
          .slice()
          .reverse()
          .find((segment) => segment.language)?.language;
      // M32: explicit instruction > saved preference > detected input > default.
      const languagePolicy = resolveResponseLanguagePolicy({
        questionText,
        outputLanguagePreference: request.outputLanguage,
        detectedInputLanguage,
      });

      // Resolve profile context once per answer request from the immutable snapshot.
      const profileContext = selectProfileContext(request.profileFacts ?? null, questionText);

      request.onPhase?.('generating');
      const answer = await this.answerEngine.generate({
        requestId: request.requestId,
        questionId,
        questionText,
        triggerType,
        conversationMode: request.conversationMode,
        responseStyle: request.responseStyle,
        outputLanguage: languagePolicy.outputLanguage,
        languageHint: languagePolicy.languageHint ?? undefined,
        segments: answerSegments,
        profileContext,
        screenContextSummary: request.screenContextSummary ?? null,
        abortSignal: request.abortSignal,
        onDelta: request.onAnswerDelta,
      });

      return {
        shouldSuggest: true,
        triggerType,
        suggestedReply: answer.answerText,
        responseLanguage:
          answer.responseLanguage ??
          (languagePolicy.outputLanguage === 'same'
            ? (languagePolicy.languageHint ?? detection.responseLanguage)
            : languagePolicy.outputLanguage),
        requiresPersonalization: answer.requiresPersonalization,
        questionId: answer.questionId,
        sourceQuestionText: questionText,
        answerId: answer.answerId,
        providerRequestId: answer.providerRequestId,
        utteranceCompleteness: 'complete',
      };
    } catch (error) {
      if (request.abortSignal?.aborted) {
        throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
      }
      if (isAssistanceServiceError(error)) {
        throw error;
      }
      if (isAiProviderError(error)) {
        throw mapProviderCategory(error.category, error);
      }
      throw createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable', {
        cause: error,
      });
    }
  }
}

function mapProviderCategory(category: AiProviderFailureCategory, cause: unknown) {
  switch (category) {
    case 'missing_configuration':
      return createAssistanceError('ASSISTANCE_NOT_CONFIGURED', 'missing_configuration', { cause });
    case 'authentication_failed':
      return createAssistanceError('ASSISTANCE_PROVIDER_REJECTED', 'provider_auth', { cause });
    case 'unsupported_model':
    case 'invalid_request':
      return createAssistanceError('ASSISTANCE_PROVIDER_REJECTED', 'unsupported_configuration', {
        cause,
      });
    case 'invalid_response':
      return createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output', { cause });
    case 'rate_limited':
    case 'quota_exceeded':
      return createAssistanceError('ASSISTANCE_RATE_LIMITED', 'rate_limited', { cause });
    case 'timeout':
      return createAssistanceError('ASSISTANCE_PROVIDER_TIMEOUT', 'timeout', { cause });
    case 'cancelled':
      return createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled', { cause });
    case 'network_error':
    case 'provider_unavailable':
    case 'unknown_provider_error':
      return createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable', {
        cause,
      });
    default: {
      const _exhaustive: never = category;
      return createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable', {
        cause: _exhaustive,
      });
    }
  }
}

export { createAssistanceError, isAssistanceServiceError } from './errors.js';
