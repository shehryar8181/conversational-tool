/**
 * Provider-neutral text-model contracts (M16).
 * Business logic depends on these types — never on OpenAI SDK shapes.
 *
 * Realtime transcription remains a separate capability (`LiveTranscriptionProvider`).
 */

/** Currently registered text providers. Only `openai` is implemented. */
export type TextProviderId = 'openai';

export const TEXT_PROVIDER_IDS = ['openai'] as const satisfies readonly TextProviderId[];

export type TextGenerationStatus = 'completed' | 'incomplete' | 'failed' | 'cancelled' | 'unknown';

/** Provider-neutral JSON Schema payload for structured outputs. */
export interface StructuredOutputSchema {
  readonly name: string;
  readonly schema: Record<string, unknown>;
  readonly strict?: boolean;
}

export type TextOutputFormat =
  | { readonly type: 'text' }
  | {
      readonly type: 'json_schema';
      readonly name: string;
      readonly schema: Record<string, unknown>;
      readonly strict?: boolean;
    };

/**
 * Bounded text-generation request.
 * Instructions and input are kept separate so adapters can map them safely.
 */
export interface TextGenerationRequest {
  /** Privileged system / developer instructions (never untrusted transcript). */
  readonly instructions: string;
  /** Untrusted or application-framed user/input content. */
  readonly input: string;
  readonly outputFormat?: TextOutputFormat;
  readonly maxOutputTokens: number;
  readonly timeoutMs?: number;
  /** Safe correlation id for diagnostics (no conversation content). */
  readonly operationId?: string;
  readonly abortSignal?: AbortSignal;
}

export interface TextTokenUsage {
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly totalTokens?: number;
}

export interface TextGenerationResponse {
  readonly provider: TextProviderId;
  readonly model: string;
  readonly status: TextGenerationStatus;
  /** Generated text (JSON string when structured output was requested). */
  readonly text: string;
  readonly usage?: TextTokenUsage;
  /** Upstream request id when safe and available. */
  readonly providerRequestId?: string;
}

export interface TextGenerationStreamHandlers {
  /** Incremental safe text deltas (never raw provider event objects). */
  readonly onDelta?: (delta: string) => void;
}

/**
 * Capability interface for ordinary text / structured-text generation.
 * Do not force realtime transcription into this contract.
 */
export interface TextModelProvider {
  readonly id: TextProviderId;
  generate(request: TextGenerationRequest): Promise<TextGenerationResponse>;
  /**
   * Optional streaming generation. Adapters that do not support streaming may
   * omit this; callers should fall back to `generate`.
   */
  generateStream?(
    request: TextGenerationRequest,
    handlers?: TextGenerationStreamHandlers,
  ): Promise<TextGenerationResponse>;
}

/** @deprecated Prefer TextModelProvider / TextGenerationRequest (M16). */
export type AiProviderId = TextProviderId;

/** @deprecated Prefer TextGenerationRequest. */
export interface AiCompletionRequest {
  prompt: string;
  model?: string;
}

/** @deprecated Prefer TextGenerationResponse. */
export interface AiCompletionResponse {
  provider: AiProviderId;
  content: string;
}

/** @deprecated Prefer TextModelProvider. */
export interface AiProvider {
  readonly id: AiProviderId;
  complete(request: AiCompletionRequest): Promise<AiCompletionResponse>;
}
