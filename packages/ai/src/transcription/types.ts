import type { TranscriptionErrorCode } from '@project/realtime';

export type LiveTranscriptionPartialEvent = {
  readonly kind: 'partial';
  readonly segmentId: string;
  readonly revision: number;
  readonly text: string;
  readonly language?: string;
};

export type LiveTranscriptionFinalEvent = {
  readonly kind: 'final';
  readonly segmentId: string;
  readonly revision: number;
  readonly text: string;
  readonly language?: string;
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

export interface LiveTranscriptionSession {
  /** Accept ordered PCM16 mono 24 kHz bytes. */
  appendAudio(pcm16le: Buffer): void;
  /** Request provider finalization for the current turn when supported. */
  commit(): void;
  /** Flush pending audio and close within a bounded timeout. */
  close(options?: { timeoutMs?: number }): Promise<void>;
}

export interface LiveTranscriptionProvider {
  readonly id: 'openai-realtime';
  createSession(options: LiveTranscriptionSessionOptions): Promise<LiveTranscriptionSession>;
}
