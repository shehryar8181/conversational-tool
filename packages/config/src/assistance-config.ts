import { getOptionalEnv } from './runtime-config.js';

/** Text-generation provider for assistance. Only `openai` is registered in M16. */
export type AssistanceTextProviderId = 'openai';

const SUPPORTED_TEXT_PROVIDERS = new Set<string>(['openai']);

export interface AssistanceConfig {
  readonly enabled: boolean;
  /**
   * Configured text provider id (`AI_TEXT_PROVIDER`).
   * Independent of TRANSCRIPTION provider selection.
   */
  readonly textProvider: AssistanceTextProviderId;
  /** Server-only OpenAI API key (shared with transcription). */
  readonly openaiApiKey: string | null;
  /**
   * Text-generation model for Responses API structured assistance.
   * Kept separate from TRANSCRIPTION_MODEL. Default: gpt-4.1-nano.
   */
  readonly model: string;
  /**
   * Model used for explicit Vision Understanding (M27) multimodal requests.
   * Defaults to OPENAI_VISION_MODEL, then OPENAI_MODEL. Must support image input.
   */
  readonly visionModel: string;
  readonly requestTimeoutMs: number;
  readonly maxOutputTokens: number;
  readonly maxContextSegments: number;
  readonly maxSegmentChars: number;
  readonly maxSuggestionChars: number;
  readonly autoDebounceMs: number;
  readonly autoCooldownMs: number;
  /** How long to wait for related speech after an incomplete utterance (ms). */
  readonly continuationWindowMs: number;
  readonly maxGenerationsPerWindow: number;
  readonly generationWindowMs: number;
  readonly maxConcurrentPerStream: number;
  readonly maxGlobalConcurrent: number;
}

function parsePositiveInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} is invalid.`);
  }
  return parsed;
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') {
    return true;
  }
  if (normalized === 'false' || normalized === '0') {
    return false;
  }
  throw new Error('ASSISTANCE_ENABLED must be true or false.');
}

function parseTextProvider(value: string | undefined): AssistanceTextProviderId {
  const normalized = (value ?? 'openai').trim().toLowerCase();
  if (!SUPPORTED_TEXT_PROVIDERS.has(normalized)) {
    throw new Error(
      'AI_TEXT_PROVIDER is unsupported. Supported values: openai. Do not set an unregistered provider.',
    );
  }
  return normalized as AssistanceTextProviderId;
}

/**
 * Loads conversation-assistance settings. Credentials remain server-only.
 * Uses OPENAI_MODEL for text generation (not TRANSCRIPTION_MODEL).
 * Provider selection via AI_TEXT_PROVIDER (default: openai).
 */
export function loadAssistanceConfig(): AssistanceConfig {
  const openaiApiKey = getOptionalEnv('OPENAI_API_KEY')?.trim() || null;
  const enabled = parseBool(getOptionalEnv('ASSISTANCE_ENABLED'), true);
  const model = getOptionalEnv('OPENAI_MODEL')?.trim() || 'gpt-4.1-nano';
  const visionModel = getOptionalEnv('OPENAI_VISION_MODEL')?.trim() || model;
  const textProvider = parseTextProvider(getOptionalEnv('AI_TEXT_PROVIDER'));

  return {
    enabled,
    textProvider,
    openaiApiKey,
    model,
    visionModel,
    requestTimeoutMs: parsePositiveInt(
      getOptionalEnv('ASSISTANCE_REQUEST_TIMEOUT_MS'),
      20_000,
      'ASSISTANCE_REQUEST_TIMEOUT_MS',
    ),
    maxOutputTokens: parsePositiveInt(
      getOptionalEnv('ASSISTANCE_MAX_OUTPUT_TOKENS'),
      // Complex architecture answers need headroom for complete JSON + answerText.
      2_500,
      'ASSISTANCE_MAX_OUTPUT_TOKENS',
    ),
    maxContextSegments: parsePositiveInt(
      getOptionalEnv('ASSISTANCE_MAX_CONTEXT_SEGMENTS'),
      12,
      'ASSISTANCE_MAX_CONTEXT_SEGMENTS',
    ),
    maxSegmentChars: parsePositiveInt(
      getOptionalEnv('ASSISTANCE_MAX_SEGMENT_CHARS'),
      1_500,
      'ASSISTANCE_MAX_SEGMENT_CHARS',
    ),
    maxSuggestionChars: parsePositiveInt(
      getOptionalEnv('ASSISTANCE_MAX_SUGGESTION_CHARS'),
      4_000,
      'ASSISTANCE_MAX_SUGGESTION_CHARS',
    ),
    autoDebounceMs: parsePositiveInt(
      getOptionalEnv('ASSISTANCE_AUTO_DEBOUNCE_MS'),
      50,
      'ASSISTANCE_AUTO_DEBOUNCE_MS',
    ),
    autoCooldownMs: parsePositiveInt(
      getOptionalEnv('ASSISTANCE_AUTO_COOLDOWN_MS'),
      250,
      'ASSISTANCE_AUTO_COOLDOWN_MS',
    ),
    continuationWindowMs: parsePositiveInt(
      getOptionalEnv('ASSISTANCE_CONTINUATION_WINDOW_MS'),
      3_500,
      'ASSISTANCE_CONTINUATION_WINDOW_MS',
    ),
    maxGenerationsPerWindow: parsePositiveInt(
      getOptionalEnv('ASSISTANCE_MAX_GENERATIONS_PER_WINDOW'),
      20,
      'ASSISTANCE_MAX_GENERATIONS_PER_WINDOW',
    ),
    generationWindowMs: parsePositiveInt(
      getOptionalEnv('ASSISTANCE_GENERATION_WINDOW_MS'),
      60_000,
      'ASSISTANCE_GENERATION_WINDOW_MS',
    ),
    maxConcurrentPerStream: parsePositiveInt(
      getOptionalEnv('ASSISTANCE_MAX_CONCURRENT_PER_STREAM'),
      1,
      'ASSISTANCE_MAX_CONCURRENT_PER_STREAM',
    ),
    maxGlobalConcurrent: parsePositiveInt(
      getOptionalEnv('ASSISTANCE_MAX_GLOBAL_CONCURRENT'),
      20,
      'ASSISTANCE_MAX_GLOBAL_CONCURRENT',
    ),
  };
}
