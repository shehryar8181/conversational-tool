import type { TranscriptionErrorCode } from '@project/realtime';

export type LiveTranscriptionPartialEvent = {
  readonly kind: 'partial';
  readonly segmentId: string;
  readonly revision: number;
  readonly text: string;
  readonly language?: string;
};

/**
 * Authoritative usage from a transcription.completed event.
 * Never derived from PCM byte length or transcript character counts.
 */
export type TranscriptionProviderUsage =
  | {
      readonly type: 'tokens';
      readonly inputTokens?: number;
      readonly outputTokens?: number;
      readonly totalTokens?: number;
    }
  | {
      readonly type: 'duration';
      /** Milliseconds derived from provider-reported seconds (rounded). */
      readonly audioDurationMs: number;
    };

export type LiveTranscriptionFinalEvent = {
  readonly kind: 'final';
  readonly segmentId: string;
  readonly revision: number;
  readonly text: string;
  readonly language?: string;
  /** Provider usage for this completed segment when present. */
  readonly usage?: TranscriptionProviderUsage;
};

export type LiveTranscriptionProviderEvent =
  | LiveTranscriptionPartialEvent
  | LiveTranscriptionFinalEvent
  | {
      readonly kind: 'error';
      readonly code: TranscriptionErrorCode;
      readonly message: string;
      readonly recoverable: boolean;
    }
  | {
      readonly kind: 'closed';
      readonly reason: string;
    };

export type LiveTranscriptionSessionOptions = {
  readonly languageHint?: string;
  readonly model: string;
  readonly onEvent: (event: LiveTranscriptionProviderEvent) => void;
};

export interface LiveTranscriptionSessionDiagnostics {
  readonly appendCount: number;
  readonly appendBytes: number;
  readonly partialEventCount: number;
  readonly finalEventCount: number;
  readonly ready: boolean;
  readonly closed: boolean;
  readonly commitCount?: number;
  readonly uncommittedBytes?: number;
  /** Monotonic ms from session ready → first append (content-free). */
  readonly msToFirstAppend?: number | null;
  /** Monotonic ms from session ready → first partial event. */
  readonly msToFirstPartial?: number | null;
  /** Monotonic ms from session ready → first final event. */
  readonly msToFirstFinal?: number | null;
  /** Why the latest provider commit was issued (content-free). */
  readonly lastCommitReason?: 'silence' | 'max_turn' | 'explicit' | 'close' | null;
  /** Trailing silence observed at the latest silence/max-turn commit (ms). */
  readonly msSinceSpeechEndAtCommit?: number | null;
}

export interface LiveTranscriptionSession {
  /** Accept ordered PCM16 mono 24 kHz bytes. */
  appendAudio(pcm16le: Buffer): void;
  /** Request provider finalization for the current turn when supported. */
  commit(): void;
  /** Flush pending audio and close within a bounded timeout. */
  close(options?: { timeoutMs?: number }): Promise<void>;
  /** Safe counters for development diagnostics (no audio/transcript content). */
  getDiagnostics?(): LiveTranscriptionSessionDiagnostics;
}

export interface LiveTranscriptionProvider {
  readonly id: 'openai-realtime';
  createSession(options: LiveTranscriptionSessionOptions): Promise<LiveTranscriptionSession>;
}
