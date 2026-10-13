import { randomUUID } from 'node:crypto';

import {
  createAnswerEngine,
  createAssistanceError,
  createTextModelProvider,
  DEFAULT_SCREEN_CODING_INSTRUCTION,
  DEFAULT_SCREEN_DEBUGGING_INSTRUCTION,
  DEFAULT_VISION_UNDERSTANDING_INSTRUCTION,
  isAiProviderError,
  isAssistanceServiceError,
  runWithAiUsageAttributionAsync,
  TEXT_GENERATION_BOUNDS,
  type AnswerEngine,
  type AnswerGenerationResult,
  type AnswerScreenTask,
} from '@project/ai';
import type { AssistanceConfig } from '@project/config';
import type { ModelRouter } from '@project/models';

import type { QuotaAdmissionService } from '../entitlements/quota-admission-service.js';
import { createRoutedEntitledTextProvider } from '../model-routing/create-routed-entitled-provider.js';
import type { FeatureFlagService } from '../feature-flags/feature-flag-service.js';
import type { UsageMeteringService } from '../usage/usage-metering-service.js';
import type { ScreenVisionUnderstandRequest } from './screen-vision-schemas.js';

export interface ScreenVisionServiceDeps {
  readonly config: AssistanceConfig;
  readonly answerEngine?: AnswerEngine;
  readonly metering?: UsageMeteringService;
  readonly admission?: QuotaAdmissionService;
  readonly featureFlags?: FeatureFlagService;
  readonly modelRouter?: ModelRouter;
  readonly userId?: string;
}

export interface ScreenVisionUnderstandResult {
  readonly requestId: string;
  readonly captureId: string;
  readonly answerId: string;
  readonly answerText: string;
  readonly responseLanguage?: string;
  readonly requiresPersonalization: boolean;
}

function decodePngBase64(imageBase64: string): Uint8Array {
  let bytes: Buffer;
  try {
    bytes = Buffer.from(imageBase64, 'base64');
  } catch {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
  if (bytes.byteLength < 8 || bytes.byteLength > TEXT_GENERATION_BOUNDS.maxImageBytes) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
  // PNG magic number
  if (
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47 ||
    bytes[4] !== 0x0d ||
    bytes[5] !== 0x0a ||
    bytes[6] !== 0x1a ||
    bytes[7] !== 0x0a
  ) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

export class ScreenVisionService {
  private readonly config: AssistanceConfig;
  private readonly answerEngine: AnswerEngine;
  private readonly userId: string | undefined;
  /** When true, a test/injected engine is used — live provider credentials are not required. */
  private readonly usingInjectedEngine: boolean;

  constructor(deps: ScreenVisionServiceDeps) {
    this.config = deps.config;
    this.userId = deps.userId;
    if (deps.answerEngine) {
      this.answerEngine = deps.answerEngine;
      this.usingInjectedEngine = true;
      return;
    }
    this.usingInjectedEngine = false;
    if (!deps.config.enabled || !deps.config.openaiApiKey) {
      throw createAssistanceError('ASSISTANCE_NOT_CONFIGURED', 'missing_configuration');
    }
    const requestTimeoutMs = Math.max(deps.config.requestTimeoutMs, 45_000);
    const textProvider =
      deps.metering && deps.admission && deps.modelRouter
        ? createRoutedEntitledTextProvider({
            router: deps.modelRouter,
            routingOperation: 'vision_understanding',
            provider: deps.config.textProvider,
            apiKey: deps.config.openaiApiKey,
            fallbackModel: deps.config.visionModel,
            requestTimeoutMs,
            metering: deps.metering,
            admission: deps.admission,
            defaultFeature: 'vision_understanding',
            defaultOperation: 'vision',
            featureFlags: deps.featureFlags,
            featureFlagKey: 'screen_vision',
          })
        : createTextModelProvider({
            provider: deps.config.textProvider,
            apiKey: deps.config.openaiApiKey,
            model: deps.config.visionModel,
            requestTimeoutMs,
          });
    this.answerEngine = createAnswerEngine({
      textProvider,
      maxOutputTokens: deps.config.maxOutputTokens,
      maxAnswerChars: deps.config.maxSuggestionChars,
    });
  }

  async understand(
    body: ScreenVisionUnderstandRequest,
    options?: { readonly abortSignal?: AbortSignal },
  ): Promise<ScreenVisionUnderstandResult> {
    if (
      !this.usingInjectedEngine &&
      (!this.config.enabled || !this.config.openaiApiKey)
    ) {
      throw createAssistanceError('ASSISTANCE_NOT_CONFIGURED', 'missing_configuration');
    }

    const pngBytes = decodePngBase64(body.imageBase64);
    const purpose = body.purpose ?? 'understand';
    const screenTask: AnswerScreenTask =
      purpose === 'coding' ? 'coding' : purpose === 'debugging' ? 'debugging' : 'understand';
    const instruction =
      body.instruction?.trim() ||
      (screenTask === 'coding'
        ? DEFAULT_SCREEN_CODING_INSTRUCTION
        : screenTask === 'debugging'
          ? DEFAULT_SCREEN_DEBUGGING_INSTRUCTION
          : DEFAULT_VISION_UNDERSTANDING_INSTRUCTION);
    // M28/M29 apply coding/debugging policy for this request only — do not persist the user's mode.
    const conversationMode =
      screenTask === 'coding'
        ? 'coding'
        : screenTask === 'debugging'
          ? 'debugging'
          : (body.conversationMode ?? 'general');
    const questionId = randomUUID();

    const feature =
      screenTask === 'coding'
        ? ('screen_coding' as const)
        : screenTask === 'debugging'
          ? ('screen_debugging' as const)
          : ('vision_understanding' as const);

    let result: AnswerGenerationResult;
    try {
      const generate = () =>
        this.answerEngine.generate({
          requestId: body.requestId,
          questionId,
          questionText: instruction,
          triggerType: 'request',
          conversationMode,
          responseStyle: body.responseStyle ?? 'balanced',
          outputLanguage: body.outputLanguage ?? 'same',
          segments: [],
          screenTask,
          screenImage: {
            captureId: body.captureId,
            mimeType: body.mimeType,
            bytes: pngBytes,
            width: body.width,
            height: body.height,
          },
          abortSignal: options?.abortSignal,
        });
      result =
        this.userId
          ? await runWithAiUsageAttributionAsync(
              {
                userId: this.userId,
                feature,
                operation: 'vision',
                correlationId: body.requestId,
              },
              generate,
            )
          : await generate();
    } catch (error) {
      if (isAssistanceServiceError(error)) {
        throw error;
      }
      if (isAiProviderError(error) && error.category === 'unsupported_model') {
        throw createAssistanceError('ASSISTANCE_PROVIDER_REJECTED', 'unsupported_configuration', {
          cause: error,
        });
      }
      throw error;
    }

    if (result.status !== 'completed' || !result.answerText.trim()) {
      throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
    }

    return {
      requestId: body.requestId,
      captureId: body.captureId,
      answerId: result.answerId,
      answerText: result.answerText,
      responseLanguage: result.responseLanguage,
      requiresPersonalization: result.requiresPersonalization,
    };
  }
}
