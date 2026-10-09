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

  async createSession(options: LiveTranscriptionSessionOptions): Promise<LiveTranscriptionSession> {
    if (this.failOnCreate) {
      throw this.failOnCreate;
    }

    let closed = false;
    let emitted = false;

    const session: LiveTranscriptionSession = {
      appendAudio: (pcm16le: Buffer): void => {
        if (closed || !this.autoRespond || emitted || pcm16le.length === 0) {
          return;
        }
        emitted = true;
        options.onEvent({
          kind: 'partial',
          segmentId: 'seg-1',
          revision: 1,
          text: 'hello',
          language: options.languageHint,
        });
        // Defer final so consumers can attach listeners after the partial arrives.
        setTimeout(() => {
          if (closed) {
            return;
          }
          options.onEvent({
            kind: 'final',
            segmentId: 'seg-1',
            revision: 2,
            text: 'hello world',
            language: options.languageHint ?? 'en',
          });
        }, 0);
      },
      commit: (): void => {
        // no-op for fake
      },
      close: async (): Promise<void> => {
        if (closed) {
          return;
        }
        closed = true;
        options.onEvent({ kind: 'closed', reason: 'client-close' });
      },
    };

    this.sessions.push(session);
    return session;
  }
}
