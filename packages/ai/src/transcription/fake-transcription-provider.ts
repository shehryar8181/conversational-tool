import type {
  LiveTranscriptionProvider,
  LiveTranscriptionSession,
  LiveTranscriptionSessionOptions,
} from './types.js';

/**
 * Deterministic in-memory provider for unit and API integration tests.
 * Emits one partial then one final after the first audio chunk by default.
 * Set `respondEveryChunk` to emit a new turn for each append (consecutive-question tests).
 */
export class FakeLiveTranscriptionProvider implements LiveTranscriptionProvider {
  readonly id = 'openai-realtime' as const;
  readonly sessions: LiveTranscriptionSession[] = [];
  failOnCreate: Error | null = null;
  autoRespond = true;
  /** When true, every audio append emits a new partial+final turn. */
  respondEveryChunk = false;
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
    let turnIndex = 0;
    let appendCount = 0;
    let appendBytes = 0;
    let partialEventCount = 0;
    let finalEventCount = 0;
    let commitCount = 0;
    let uncommittedBytes = 0;
    const readyAtMs = performance.now();
    let firstAppendAtMs: number | null = null;
    let firstPartialAtMs: number | null = null;
    let firstFinalAtMs: number | null = null;

    const emitTranscriptIfNeeded = (): void => {
      if (!this.autoRespond || appendCount === 0) {
        return;
      }
      if (emitted && !this.respondEveryChunk) {
        return;
      }
      emitted = true;
      turnIndex += 1;
      const segmentId = `seg-${turnIndex}`;
      const finalText = this.finalText;
      partialEventCount += 1;
      if (firstPartialAtMs === null) {
        firstPartialAtMs = performance.now();
      }
      options.onEvent({
        kind: 'partial',
        segmentId,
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
        if (firstFinalAtMs === null) {
          firstFinalAtMs = performance.now();
        }
        options.onEvent({
          kind: 'final',
          segmentId,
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
        if (firstAppendAtMs === null) {
          firstAppendAtMs = performance.now();
        }
        if (!this.autoRespond) {
          return;
        }
        if (emitted && !this.respondEveryChunk) {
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
        msToFirstAppend: firstAppendAtMs !== null ? Math.round(firstAppendAtMs - readyAtMs) : null,
        msToFirstPartial:
          firstPartialAtMs !== null ? Math.round(firstPartialAtMs - readyAtMs) : null,
        msToFirstFinal: firstFinalAtMs !== null ? Math.round(firstFinalAtMs - readyAtMs) : null,
      }),
    };

    this.sessions.push(session);
    return session;
  }
}
