export type {
  AiCompletionRequest,
  AiCompletionResponse,
  AiProvider,
  AiProviderId,
  StructuredOutputSchema,
  TextGenerationRequest,
  TextGenerationResponse,
  TextGenerationStatus,
  TextInputImageMimeType,
  TextInputImagePart,
  TextInputPart,
  TextInputTextPart,
  TextModelProvider,
  TextOutputFormat,
  TextProviderId,
  TextTokenUsage,
} from './provider-types.js';

export { TEXT_INPUT_IMAGE_MIME_TYPES, TEXT_PROVIDER_IDS } from './provider-types.js';

export type {
  AiProviderFailureCategory,
  AiProviderError,
  AiProviderErrorDiagnostics,
} from './provider/errors.js';
export {
  createAiProviderError,
  extractSafeProviderDiagnostics,
  isAiProviderError,
  isRetryableCategory,
  normalizeProviderFailure,
} from './provider/errors.js';

export { TEXT_GENERATION_BOUNDS } from './provider/bounds.js';

export {
  createTextModelProvider,
  isSupportedTextProviderId,
  type TextModelProviderFactoryConfig,
} from './provider/registry.js';

export {
  OpenAiTextProvider,
  createOpenAiTextProvider,
  validateTextGenerationRequest,
  type OpenAiTextProviderConfig,
} from './provider/openai-text-provider.js';

export { createOpenAiSdkClient, type OpenAiClientOptions } from './provider/openai-client.js';

export { FakeTextModelProvider } from './provider/fake-text-provider.js';

export {
  AI_USAGE_FEATURES,
  AI_USAGE_MEASUREMENT_SOURCES,
  AI_USAGE_OPERATIONS,
  AI_USAGE_OUTCOMES,
  inferFeatureFromOperationId,
  inferOperationFromFeature,
  isAiUsageFeature,
  isAiUsageOperation,
  type AiUsageAttribution,
  type AiUsageEventDraft,
  type AiUsageFeature,
  type AiUsageMeasurementSource,
  type AiUsageOperation,
  type AiUsageOutcome,
  type AiUsageProviderId,
  type AiUsageRecorder,
  type ValidatedTokenUsage,
} from './usage/types.js';
export {
  getAiUsageAttribution,
  runWithAiUsageAttribution,
  runWithAiUsageAttributionAsync,
} from './usage/attribution-context.js';
export {
  MAX_PLAUSIBLE_AUDIO_DURATION_MS,
  MAX_PLAUSIBLE_TOKEN_COUNT,
  normalizeProviderTokenUsage,
  normalizeTranscriptionProviderUsage,
} from './usage/normalize-usage.js';
export {
  createMeteredTextModelProvider,
  type MeteredTextModelProviderOptions,
} from './usage/metered-provider.js';

export {
  createRoutedTextModelProvider,
  type RoutedTextModelProviderOptions,
} from './routing/routed-text-provider.js';
export { isModelRoutingOperationFromFeature } from './routing/operation-map.js';

export type {
  LiveTranscriptionFinalEvent,
  LiveTranscriptionPartialEvent,
  LiveTranscriptionProvider,
  LiveTranscriptionProviderEvent,
  LiveTranscriptionSession,
  LiveTranscriptionSessionDiagnostics,
  LiveTranscriptionSessionOptions,
  TranscriptionProviderUsage,
} from './transcription/types.js';

export {
  OpenAiRealtimeTranscriptionProvider,
  classifyProviderError,
  createOpenAiRealtimeTranscriptionProvider,
  parseTranscriptionUsage,
  type OpenAiRealtimeTranscriptionConfig,
  type ProviderFailureCategory,
} from './transcription/openai-realtime-transcription.js';

export { FakeLiveTranscriptionProvider } from './transcription/fake-transcription-provider.js';

export {
  createClientSpeechEndState,
  observeClientSpeechEnd,
  pcm16AvgAbsEnergy,
  type ClientSpeechEndConfig,
  type ClientSpeechEndDecision,
  type ClientSpeechEndState,
  type SpeechEndCommitReason,
} from './transcription/client-speech-end.js';

export type {
  AssistanceGenerationRequest,
  AssistanceGenerationResult,
  AssistanceProviderFailureCategory,
  AssistanceTranscriptSegment,
  ConversationAssistanceService,
} from './assistance/types.js';

export {
  OpenAiAssistanceService,
  createAssistanceError,
  createConversationAssistanceService,
  createOpenAiAssistanceService,
  isAssistanceServiceError,
  type ConversationAssistanceServiceConfig,
  type OpenAiAssistanceServiceConfig,
} from './assistance/openai-assistance.js';

export { DEFAULT_DETECTION_MAX_OUTPUT_TOKENS } from './assistance/assistance-service.js';

export {
  estimateUsageCost,
  type UsageCostEstimate,
  type UsageCostEstimateStatus,
  type UsageCostRates,
  type UsageCostUnits,
} from './cost/estimate-usage-cost.js';

export { FakeConversationAssistanceService } from './assistance/fake-assistance.js';

export {
  ASSISTANCE_JSON_SCHEMA,
  assistanceModelResultSchema,
  normalizeAssistanceResult,
} from './assistance/result-schema.js';

export { buildAssistanceInput, buildAssistanceInstructions } from './assistance/prompt.js';

export type {
  QuestionDetectionRequest,
  QuestionDetectionResult,
  QuestionDetectionService,
} from './detection/types.js';

export {
  createQuestionDetectionService,
  type QuestionDetectionServiceConfig,
} from './detection/detection-service.js';

export { FakeQuestionDetectionService } from './detection/fake-detection.js';

export {
  QUESTION_DETECTION_JSON_SCHEMA,
  questionDetectionModelResultSchema,
  normalizeDetectionResult,
} from './detection/result-schema.js';

export type {
  AnswerEngine,
  AnswerGenerationRequest,
  AnswerGenerationResult,
  AnswerGenerationStatus,
  AnswerScreenImage,
  AnswerScreenTask,
} from './answer/types.js';

export {
  DEFAULT_VISION_UNDERSTANDING_INSTRUCTION,
  DEFAULT_LIVE_SCREEN_CONTEXT_INSTRUCTION,
  VISION_UNDERSTANDING_POLICY,
  buildVisionUnderstandingGuidance,
  hasScreenImage,
  isVisionUnderstandingRequest,
} from './answer/vision-understanding-policy.js';

export {
  DEFAULT_SCREEN_CODING_INSTRUCTION,
  SCREEN_CODING_INTERPRETATION_POLICY,
  buildScreenCodingGuidance,
  isScreenCodingRequest,
} from './answer/screen-coding-policy.js';

export {
  DEFAULT_SCREEN_DEBUGGING_INSTRUCTION,
  SCREEN_DEBUGGING_INTERPRETATION_POLICY,
  buildScreenDebuggingGuidance,
  isScreenDebuggingRequest,
} from './answer/screen-debugging-policy.js';

export {
  mapResponsesInput,
  validateTextGenerationInput,
  isTextInputImageMimeType,
} from './provider/openai-text-provider.js';

export {
  buildProviderInput,
  createAnswerEngine,
  validateAnswerRequest,
  MAX_ANSWER_CONTEXT_SEGMENTS,
  MAX_ANSWER_QUESTION_CHARS,
  type AnswerEngineConfig,
} from './answer/answer-service.js';

export { FakeAnswerEngine } from './answer/fake-answer-engine.js';

export {
  ANSWER_JSON_SCHEMA,
  MAX_ANSWER_CHARS,
  MAX_ANSWER_CHARS_PARSE,
  answerModelResultSchema,
  normalizeAnswerResult,
  recoverTruncatedAnswerPayload,
} from './answer/result-schema.js';

export { buildAnswerInput, buildAnswerInstructions } from './answer/prompt.js';

export {
  MAX_PROFILE_CONTEXT_CHARS,
  classifyProfileRelevance,
  formatProfileContextForPrompt,
  selectProfileContext,
  type ProfileContextCategory,
  type SelectedProfileContext,
  type UserProfileFacts,
} from './answer/profile-context.js';

export {
  RESUME_EXTRACTION_INSTRUCTIONS,
  RESUME_EXTRACTION_JSON_SCHEMA,
  RESUME_EXTRACTION_SCHEMA_NAME,
  buildResumeExtractionRequest,
  extractResumeFactsWithProvider,
  parseResumeExtractionResponse,
  type ExtractedResumeDraft,
  type ExtractedResumeExperience,
  type ExtractedResumeLanguage,
  type ExtractedResumeLink,
} from './answer/resume-extraction.js';

export {
  buildBehavioralInterviewGuidance,
  classifyBehavioralCategory,
  hasUsableBehavioralProfileFacts,
  isBehavioralQuestion,
  type BehavioralQuestionCategory,
} from './answer/behavioral-interview-policy.js';

export {
  buildTechnicalInterviewGuidance,
  classifyTechnicalQuestionShape,
  inferTechnicalInterviewLevel,
  isTechnicalQuestion,
  type TechnicalInterviewLevel,
  type TechnicalQuestionShape,
} from './answer/technical-interview-policy.js';

export {
  buildSystemDesignGuidance,
  classifySystemDesignShape,
  isSystemDesignQuestion,
  type SystemDesignShape,
} from './answer/system-design-policy.js';

export {
  buildCodingInterviewGuidance,
  classifyCodingQuestionShape,
  detectCodingLanguageHint,
  isCodingQuestion,
  requiresCodingSolutionArtifact,
  type CodingLanguageHint,
  type CodingQuestionShape,
} from './answer/coding-interview-policy.js';

export {
  buildDebuggingInterviewGuidance,
  classifyDebuggingQuestionShape,
  isDebuggingQuestion,
  type DebuggingQuestionShape,
} from './answer/debugging-interview-policy.js';

export {
  buildMeetingModeGuidance,
  classifyMeetingRequestShape,
  isMeetingNotesRequest,
  isMeetingRelevantRequest,
  MEETING_SUMMARY_INSTRUCTION,
  MEETING_ACTION_ITEMS_INSTRUCTION,
  type MeetingRequestShape,
} from './answer/meeting-mode-policy.js';

export {
  buildClientBusinessModeGuidance,
  classifyClientBusinessRequestShape,
  isClientRequirementsRequest,
  isClientPricingSensitiveAsk,
  isClientBusinessRelevantRequest,
  CLIENT_CLARIFY_REQUIREMENTS_INSTRUCTION,
  CLIENT_FOLLOW_UP_DRAFT_INSTRUCTION,
  type ClientBusinessRequestShape,
} from './answer/client-business-mode-policy.js';

export {
  classifyAnswerDepth,
  resolveAnswerOutputTokens,
  buildAnswerDepthGuidance,
  extractSubstantiveParts,
  planAnswerGeneration,
  type AnswerDepthTier,
} from './answer/answer-depth-policy.js';

export {
  DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION,
  DISTRIBUTED_LOCKING_COVERAGE_DIMENSIONS,
  evaluateDistributedLockingIdempotencyCoverage,
  looksExcessivelyLongForSimple,
  looksTooShallowForComplex,
} from './answer/answer-completeness-eval.js';

export {
  MOCK_INTERVIEW_QUALITY_CASES,
  MOCK_INTERVIEW_GOOD_ANSWERS,
  NATURAL_DELIVERY_EVAL_CASES,
  evaluateQualityCase,
  looksFormulaicTechnicalDelivery,
  passesNaturalDeliveryHeuristics,
  type QualityCase,
  type QualityDimension,
} from './answer/answer-quality-eval.js';

export {
  TECHNICAL_ACCURACY_POLICY,
  MULTI_REGION_ACCURACY_GUIDANCE,
  LATENCY_INVESTIGATION_GUIDANCE,
  EVENT_PROCESSING_ACCURACY_GUIDANCE,
  CACHE_ACCURACY_GUIDANCE,
  BILLING_IDEMPOTENCY_GUIDANCE,
  buildTechnicalAccuracyGuidance,
  buildTopicAccuracyGuidance,
} from './answer/technical-accuracy-policy.js';

export {
  HUMANIZATION_EVAL_CASES,
  HUMANIZATION_POLICY,
  buildLanguageHumanizationGuidance,
  buildModeHumanizationGuidance,
  buildStyleHumanizationGuidance,
  containsDiscouragedFiller,
  containsRepetitiveCloser,
  looksFormulaicTechnicalBoilerplate,
  looksLikeInventedPersonalHistory,
  looksLikeQuestionRestatement,
  looksOverlyTemplated,
  passesHumanizationHeuristics,
  type HumanizationEvalCase,
} from './answer/humanization-policy.js';

export {
  isUnrelatedNewQuestion,
  resolveSourceQuestionText,
  selectAssistanceContextSegments,
  LOGICAL_QUESTION_MAX_CHARS,
  LOGICAL_QUESTION_MAX_CONTEXT_SEGMENTS,
} from './assistance/logical-question.js';

export type {
  TranslationEngine,
  TranslationFormality,
  TranslationRequest,
  TranslationResult,
  LanguageBarrierSuggestReplyRequest,
  LanguageBarrierSuggestReplyResult,
} from './translate/types.js';

export {
  createTranslationEngine,
  validateTranslationRequest,
  validateSuggestReplyRequest,
  MAX_TRANSLATION_SOURCE_CHARS,
  MAX_SUGGEST_INSTRUCTION_CHARS,
  MIN_TRANSLATION_SOURCE_CHARS,
  type TranslationEngineConfig,
} from './translate/translation-service.js';

export { FakeTranslationEngine } from './translate/fake-translation-engine.js';

export {
  buildTranslationInstructions,
  buildTranslationInput,
  buildSuggestReplyInstructions,
  buildSuggestReplyInput,
} from './translate/prompt.js';

export {
  TRANSLATION_JSON_SCHEMA,
  SUGGEST_REPLY_JSON_SCHEMA,
  MAX_TRANSLATION_CHARS,
  MAX_SUGGEST_REPLY_CHARS,
  translationModelResultSchema,
  suggestReplyModelResultSchema,
} from './translate/result-schema.js';

export {
  normalizeLanguagePairTag,
  sameLanguagePrimary,
  isConcreteLanguagePreference,
} from './translate/language-pair.js';
