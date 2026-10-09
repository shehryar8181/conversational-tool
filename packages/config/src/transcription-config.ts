import { getOptionalEnv } from './runtime-config.js';

export type TranscriptionProviderId = 'openai-realtime';

export interface TranscriptionConfig {
  readonly enabled: boolean;
  readonly provider: TranscriptionProviderId;
  /** Server-only OpenAI API key; never expose to Electron/renderer. */
  readonly openaiApiKey: string | null;
  readonly openaiRealtimeUrl: string;
  readonly model: string;
  readonly maxStreamsPerUser: number;
  readonly maxGlobalStreams: number;
  readonly maxStreamDurationMs: number;
  readonly maxAudioBytesPerStream: number;
  readonly maxChunksPerWindow: number;
  readonly chunkRateWindowMs: number;
  readonly providerConnectTimeoutMs: number;
  readonly providerShutdownTimeoutMs: number;
  readonly maxPendingProviderBytes: number;
  /** Silence (ms) before committing a speech turn for models without server VAD. */
  readonly commitSilenceMs: number;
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
  throw new Error('TRANSCRIPTION_ENABLED must be true or false.');
}

/**
 * Loads live-transcription settings. Credentials remain server-only.
 * When the API key is missing, the endpoint rejects starts with a safe error
 * rather than fabricating transcripts.
 */
export function loadTranscriptionConfig(): TranscriptionConfig {
  const openaiApiKey = getOptionalEnv('OPENAI_API_KEY')?.trim() || null;
  const enabled = parseBool(getOptionalEnv('TRANSCRIPTION_ENABLED'), true);

  const openaiRealtimeUrl =
    getOptionalEnv('OPENAI_REALTIME_TRANSCRIPTION_URL')?.trim() ||
    'wss://api.openai.com/v1/realtime?intent=transcription';

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(openaiRealtimeUrl);
  } catch {
    throw new Error('OPENAI_REALTIME_TRANSCRIPTION_URL is invalid.');
  }
  if (parsedUrl.protocol !== 'wss:' && parsedUrl.protocol !== 'ws:') {
    throw new Error('OPENAI_REALTIME_TRANSCRIPTION_URL must use ws or wss.');
  }
  // Never allow a model query param — it selects conversation mode and breaks transcription.
  if (parsedUrl.searchParams.has('model')) {
    throw new Error('OPENAI_REALTIME_TRANSCRIPTION_URL must not include a model query parameter.');
  }

  const model = getOptionalEnv('TRANSCRIPTION_MODEL')?.trim() || 'gpt-4o-mini-transcribe';

  return {
    enabled,
    provider: 'openai-realtime',
    openaiApiKey,
    openaiRealtimeUrl: parsedUrl.toString(),
    model,
    maxStreamsPerUser: parsePositiveInt(
      getOptionalEnv('TRANSCRIPTION_MAX_STREAMS_PER_USER'),
      1,
      'TRANSCRIPTION_MAX_STREAMS_PER_USER',
    ),
    maxGlobalStreams: parsePositiveInt(
      getOptionalEnv('TRANSCRIPTION_MAX_GLOBAL_STREAMS'),
      100,
      'TRANSCRIPTION_MAX_GLOBAL_STREAMS',
    ),
    maxStreamDurationMs: parsePositiveInt(
      getOptionalEnv('TRANSCRIPTION_MAX_STREAM_DURATION_MS'),
      30 * 60_000,
      'TRANSCRIPTION_MAX_STREAM_DURATION_MS',
    ),
    maxAudioBytesPerStream: parsePositiveInt(
      getOptionalEnv('TRANSCRIPTION_MAX_AUDIO_BYTES_PER_STREAM'),
      50 * 1024 * 1024,
      'TRANSCRIPTION_MAX_AUDIO_BYTES_PER_STREAM',
    ),
    maxChunksPerWindow: parsePositiveInt(
      getOptionalEnv('TRANSCRIPTION_MAX_CHUNKS_PER_WINDOW'),
      120,
      'TRANSCRIPTION_MAX_CHUNKS_PER_WINDOW',
    ),
    chunkRateWindowMs: parsePositiveInt(
      getOptionalEnv('TRANSCRIPTION_CHUNK_RATE_WINDOW_MS'),
      10_000,
      'TRANSCRIPTION_CHUNK_RATE_WINDOW_MS',
    ),
    providerConnectTimeoutMs: parsePositiveInt(
      getOptionalEnv('TRANSCRIPTION_PROVIDER_CONNECT_TIMEOUT_MS'),
      15_000,
      'TRANSCRIPTION_PROVIDER_CONNECT_TIMEOUT_MS',
    ),
    providerShutdownTimeoutMs: parsePositiveInt(
      getOptionalEnv('TRANSCRIPTION_PROVIDER_SHUTDOWN_TIMEOUT_MS'),
      5_000,
      'TRANSCRIPTION_PROVIDER_SHUTDOWN_TIMEOUT_MS',
    ),
    maxPendingProviderBytes: parsePositiveInt(
      getOptionalEnv('TRANSCRIPTION_MAX_PENDING_PROVIDER_BYTES'),
      512 * 1024,
      'TRANSCRIPTION_MAX_PENDING_PROVIDER_BYTES',
    ),
    commitSilenceMs: parsePositiveInt(
      getOptionalEnv('TRANSCRIPTION_COMMIT_SILENCE_MS'),
      700,
      'TRANSCRIPTION_COMMIT_SILENCE_MS',
    ),
  };
}
