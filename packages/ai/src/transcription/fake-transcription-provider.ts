import type {
  LiveTranscriptionProvider,
  LiveTranscriptionSession,
  LiveTranscriptionSessionOptions,
} from './types.js';

/**
 * Deterministic in-memory provider for unit and API integration tests.
 * Emits one partial then one final after the first audio chunk.
 */
export class FakeLiveTranscriptionProvider implements LiveTranscriptionProvider {
  readonly id = 'openai-realtime' as const;
  readonly sessions: LiveTranscriptionSession[] = [];
  failOnCreate: Error | null = null;
  autoRespond = true;
  /** Finalized transcript text emitted after the first audio chunk. */
  finalText = 'hello world';
  /** When set, emit this error from close()/commit() while finalizing. */
  errorOnCommit: { code: string; message?: string; recoverable?: boolean } | null = null;
  closeDelayMs = 0;

  async createSession(options: LiveTranscriptionSessionOptions): Promise<LiveTranscriptionSession> {
    if (this.failOnCreate) {
      throw this.failOnCreate;
    }

    let closed = false;
    let finalizing = false;
    let emitted = false;
    let appendCount = 0;
    let appendBytes = 0;
    let partialEventCount = 0;
    let finalEventCount = 0;
    let commitCount = 0;
    let uncommittedBytes = 0;

    const emitTranscriptIfNeeded = (): void => {
      if (!this.autoRespond || emitted || appendCount === 0) {
        return;
      }
      emitted = true;
      partialEventCount += 1;
      const finalText = this.finalText;
      options.onEvent({
        kind: 'partial',
        segmentId: 'seg-1',
        revision: 1,
        text: finalText.slice(0, Math.max(1, Math.floor(finalText.length / 2))),
        language: options.languageHint,
      });
      // Defer final across a macrotask gap so websocket clients can attach
      // a listener after receiving the partial (ws may flush frames synchronously).
      setTimeout(() => {
        if (closed) {
          return;
        }
        finalEventCount += 1;
        options.onEvent({
          kind: 'final',
          segmentId: 'seg-1',
          revision: 2,
          text: finalText,
          language: options.languageHint ?? 'en',
        });
      }, 15);
    };

    const session: LiveTranscriptionSession = {
      appendAudio: (pcm16le: Buffer): void => {
        if (closed || finalizing || pcm16le.length === 0) {
          return;
        }
        appendCount += 1;
        appendBytes += pcm16le.length;
        uncommittedBytes += pcm16le.length;
        if (!this.autoRespond || emitted) {
          return;
        }
        emitTranscriptIfNeeded();
      },
      commit: (): void => {
        if (closed || uncommittedBytes <= 0) {
          return;
        }
        if (this.errorOnCommit) {
          options.onEvent({
            kind: 'error',
            code: this.errorOnCommit.code as never,
            message: this.errorOnCommit.message ?? 'commit rejected',
            recoverable: this.errorOnCommit.recoverable ?? false,
          });
          return;
        }
        uncommittedBytes = 0;
        commitCount += 1;
        emitTranscriptIfNeeded();
      },
      close: async (): Promise<void> => {
        if (closed) {
          return;
        }
        finalizing = true;
        if (uncommittedBytes > 0) {
          session.commit();
        }
        if (this.closeDelayMs > 0) {
          await new Promise<void>((resolve) => {
            setTimeout(resolve, this.closeDelayMs);
          });
        }
        closed = true;
        options.onEvent({ kind: 'closed', reason: 'client-close' });
      },
      getDiagnostics: () => ({
        appendCount,
        appendBytes,
        partialEventCount,
        finalEventCount,
        ready: !closed,
        closed,
        commitCount,
        uncommittedBytes,
      }),
    };

    this.sessions.push(session);
    return session;
  }
}
