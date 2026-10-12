import {
  ModelRouter,
  ModelRoutingError,
  shouldAttemptFallback,
  type ModelCapabilityRequirements,
  type ModelRoutingOperation,
  type RoutedModelCandidate,
} from '@project/models';

import { createAiProviderError, isAiProviderError } from '../provider/errors.js';
import type {
  TextGenerationRequest,
  TextGenerationResponse,
  TextGenerationStreamHandlers,
  TextInputPart,
  TextModelProvider,
} from '../provider/types.js';
import { isModelRoutingOperationFromFeature } from './operation-map.js';

export interface RoutedTextModelProviderOptions {
  readonly provider: TextModelProvider;
  readonly router: ModelRouter;
  /**
   * Default routing operation when request attribution does not imply one.
   * Must be a registered M41 operation.
   */
  readonly defaultOperation: ModelRoutingOperation;
}

/**
 * M41 routing wrapper: resolves a validated model before each provider attempt
 * and advances through configured compatible fallbacks on eligible failures.
 *
 * Wraps the entitled/metered provider so each attempt remains a distinct
 * M37/M38 cycle. Does not bypass feature flags, quotas, or entitlements.
 */
export function createRoutedTextModelProvider(
  options: RoutedTextModelProviderOptions,
): TextModelProvider {
  return new RoutedTextModelProvider(options);
}

class RoutedTextModelProvider implements TextModelProvider {
  readonly id: TextModelProvider['id'];
  readonly defaultModel?: string;
  private readonly inner: TextModelProvider;
  private readonly router: ModelRouter;
  private readonly defaultOperation: ModelRoutingOperation;

  constructor(options: RoutedTextModelProviderOptions) {
    this.inner = options.provider;
    this.id = options.provider.id;
    this.defaultModel = options.provider.defaultModel;
    this.router = options.router;
    this.defaultOperation = options.defaultOperation;
  }

  async generate(request: TextGenerationRequest): Promise<TextGenerationResponse> {
    return this.runWithRouting(request, (req) => this.inner.generate(req), false);
  }

  async generateStream(
    request: TextGenerationRequest,
    handlers?: TextGenerationStreamHandlers,
  ): Promise<TextGenerationResponse> {
    if (!this.inner.generateStream) {
      return this.generate(request);
    }
    const stream = this.inner.generateStream.bind(this.inner);
    return this.runWithRouting(request, (req) => stream(req, handlers), true, handlers);
  }

  private async runWithRouting(
    request: TextGenerationRequest,
    invoke: (request: TextGenerationRequest) => Promise<TextGenerationResponse>,
    streaming: boolean,
    handlers?: TextGenerationStreamHandlers,
  ): Promise<TextGenerationResponse> {
    const operation = resolveRoutingOperation(request, this.defaultOperation);
    const requirements = deriveRequirements(request, streaming);

    let decision;
    try {
      decision = this.router.resolve({ operation, requirements });
    } catch (error) {
      if (error instanceof ModelRoutingError) {
        throw createAiProviderError('unsupported_model', { cause: error });
      }
      throw error;
    }

    if (decision.selected.adapterKind !== 'text') {
      throw createAiProviderError('unsupported_model');
    }

    const candidates: RoutedModelCandidate[] = [
      decision.selected,
      ...decision.fallbacks,
    ];

    let partialOutputEmitted = false;
    const guardedHandlers: TextGenerationStreamHandlers | undefined = handlers
      ? {
          onDelta: (delta) => {
            if (delta) {
              partialOutputEmitted = true;
            }
            handlers.onDelta?.(delta);
          },
        }
      : undefined;

    let lastError: unknown;
    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[index]!;
      const attemptRequest: TextGenerationRequest = {
        ...request,
        model: candidate.providerFacingId,
      };

      try {
        if (streaming && this.inner.generateStream && guardedHandlers) {
          return await this.inner.generateStream(attemptRequest, guardedHandlers);
        }
        return await invoke(attemptRequest);
      } catch (error) {
        lastError = error;
        const category = isAiProviderError(error) ? error.category : 'unknown_provider_error';
        const remaining = candidates.length - index - 1;
        const decisionFallback = shouldAttemptFallback({
          category,
          allowFallback: decision.policy.allowFallback,
          remainingCandidates: remaining,
          partialOutputEmitted,
          cancelled:
            Boolean(request.abortSignal?.aborted) ||
            (isAiProviderError(error) && error.category === 'cancelled'),
        });
        if (!decisionFallback.allowed) {
          throw error;
        }
      }
    }

    throw lastError ?? createAiProviderError('provider_unavailable');
  }
}

function resolveRoutingOperation(
  request: TextGenerationRequest,
  fallback: ModelRoutingOperation,
): ModelRoutingOperation {
  const fromOperationId = isModelRoutingOperationFromFeature(request.operationId);
  return fromOperationId ?? fallback;
}

function deriveRequirements(
  request: TextGenerationRequest,
  streaming: boolean,
): ModelCapabilityRequirements {
  const hasImage = Array.isArray(request.input)
    ? (request.input as readonly TextInputPart[]).some((part) => part.type === 'input_image')
    : false;
  return {
    streaming: streaming || undefined,
    structuredOutput: request.outputFormat?.type === 'json_schema' || undefined,
    imageInput: hasImage || undefined,
  };
}
