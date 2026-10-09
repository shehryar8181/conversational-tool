/** Canonical microphone transcription audio format (OpenAI Realtime pcm16). */
export const TRANSCRIPTION_SAMPLE_RATE_HZ = 24_000 as const;
export const TRANSCRIPTION_CHANNEL_COUNT = 1 as const;
export const TRANSCRIPTION_AUDIO_ENCODING = 'pcm16' as const;

/** Target chunk duration for capture → protocol frames. */
export const TRANSCRIPTION_CHUNK_DURATION_MS = 100 as const;

/** Samples / bytes per 100 ms mono PCM16 frame at 24 kHz. */
export const TRANSCRIPTION_SAMPLES_PER_CHUNK =
  (TRANSCRIPTION_SAMPLE_RATE_HZ * TRANSCRIPTION_CHUNK_DURATION_MS) / 1000;
export const TRANSCRIPTION_BYTES_PER_CHUNK = TRANSCRIPTION_SAMPLES_PER_CHUNK * 2;

/** Maximum decoded PCM bytes accepted in one `audio.chunk` payload. */
export const TRANSCRIPTION_MAX_AUDIO_BYTES = 9_600;

/** Maximum base64 character length for one audio payload (~7.2 KiB decoded). */
export const TRANSCRIPTION_MAX_AUDIO_BASE64_LENGTH = 12_800;

/** Maximum UTF-16 length for a single transcript text field. */
export const TRANSCRIPTION_MAX_TEXT_LENGTH = 4_096;

/** Maximum in-memory transcript segments retained in the desktop UI. */
export const TRANSCRIPTION_MAX_VISIBLE_SEGMENTS = 200;
