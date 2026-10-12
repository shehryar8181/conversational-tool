import type { LiveTranscriptionSession } from '@project/ai';
import type { TranscriptionConfig } from '@project/config';
import type { TranscriptionAudioFormat } from '@project/realtime';

export type TranscriptionStreamState = 'starting' | 'ready' | 'stopping' | 'stopped';

export interface TranscriptionStreamEntry {
  readonly streamId: string;
  readonly connectionId: string;
  readonly userId: string;
  readonly audioFormat: TranscriptionAudioFormat;
  readonly languageHint?: string;
  readonly startedAt: Date;
  state: TranscriptionStreamState;
  expectedSequence: number;
  audioBytesReceived: number;
  chunkTimestamps: number[];
  providerSession: LiveTranscriptionSession | null;
  durationTimer: NodeJS.Timeout | null;
  cleanedUp: boolean;
  /** M38 session-level quota reservation attempt id (one per provider session). */
  quotaAttemptId?: string;
  /** M41 provider-facing model used for this session. */
  selectedModel?: string;
}

export class TranscriptionStreamRegistry {
  private readonly byStreamId = new Map<string, TranscriptionStreamEntry>();
  private readonly byConnectionId = new Map<string, string>();
  private readonly byUserId = new Map<string, Set<string>>();

  constructor(private readonly config: TranscriptionConfig) {}

  canAccept(userId: string): { ok: true } | { ok: false; reason: 'user' | 'global' } {
    if (this.byStreamId.size >= this.config.maxGlobalStreams) {
      return { ok: false, reason: 'global' };
    }
    const userStreams = this.byUserId.get(userId);
    if (userStreams && userStreams.size >= this.config.maxStreamsPerUser) {
      return { ok: false, reason: 'user' };
    }
    return { ok: true };
  }

  getByConnection(connectionId: string): TranscriptionStreamEntry | undefined {
    const streamId = this.byConnectionId.get(connectionId);
    return streamId ? this.byStreamId.get(streamId) : undefined;
  }

  get(streamId: string): TranscriptionStreamEntry | undefined {
    return this.byStreamId.get(streamId);
  }

  register(input: {
    streamId: string;
    connectionId: string;
    userId: string;
    audioFormat: TranscriptionAudioFormat;
    languageHint?: string;
  }): TranscriptionStreamEntry {
    if (this.byConnectionId.has(input.connectionId)) {
      throw new Error('Connection already has an active transcription stream.');
    }
    const entry: TranscriptionStreamEntry = {
      streamId: input.streamId,
      connectionId: input.connectionId,
      userId: input.userId,
      audioFormat: input.audioFormat,
      languageHint: input.languageHint,
      startedAt: new Date(),
      state: 'starting',
      expectedSequence: 0,
      audioBytesReceived: 0,
      chunkTimestamps: [],
      providerSession: null,
      durationTimer: null,
      cleanedUp: false,
    };
    this.byStreamId.set(entry.streamId, entry);
    this.byConnectionId.set(entry.connectionId, entry.streamId);
    const userSet = this.byUserId.get(entry.userId) ?? new Set<string>();
    userSet.add(entry.streamId);
    this.byUserId.set(entry.userId, userSet);
    return entry;
  }

  markReady(streamId: string, providerSession: LiveTranscriptionSession): void {
    const entry = this.byStreamId.get(streamId);
    if (!entry || entry.cleanedUp) {
      return;
    }
    entry.state = 'ready';
    entry.providerSession = providerSession;
  }

  markStopping(streamId: string): void {
    const entry = this.byStreamId.get(streamId);
    if (!entry || entry.cleanedUp) {
      return;
    }
    entry.state = 'stopping';
  }

  recordChunk(
    streamId: string,
    sequence: number,
    byteLength: number,
  ):
    | { ok: true }
    | {
        ok: false;
        reason: 'not-ready' | 'sequence' | 'rate' | 'bytes';
      } {
    const entry = this.byStreamId.get(streamId);
    if (!entry || entry.cleanedUp || entry.state !== 'ready') {
      return { ok: false, reason: 'not-ready' };
    }
    if (sequence !== entry.expectedSequence) {
      return { ok: false, reason: 'sequence' };
    }
    const now = Date.now();
    entry.chunkTimestamps = entry.chunkTimestamps.filter(
      (ts) => now - ts < this.config.chunkRateWindowMs,
    );
    if (entry.chunkTimestamps.length >= this.config.maxChunksPerWindow) {
      return { ok: false, reason: 'rate' };
    }
    if (entry.audioBytesReceived + byteLength > this.config.maxAudioBytesPerStream) {
      return { ok: false, reason: 'bytes' };
    }
    entry.chunkTimestamps.push(now);
    entry.expectedSequence += 1;
    entry.audioBytesReceived += byteLength;
    return { ok: true };
  }

  async cleanup(streamId: string): Promise<boolean> {
    const entry = this.byStreamId.get(streamId);
    if (!entry || entry.cleanedUp) {
      return false;
    }
    entry.cleanedUp = true;
    entry.state = 'stopped';
    if (entry.durationTimer) {
      clearTimeout(entry.durationTimer);
      entry.durationTimer = null;
    }
    const provider = entry.providerSession;
    entry.providerSession = null;
    this.byStreamId.delete(streamId);
    this.byConnectionId.delete(entry.connectionId);
    const userSet = this.byUserId.get(entry.userId);
    if (userSet) {
      userSet.delete(streamId);
      if (userSet.size === 0) {
        this.byUserId.delete(entry.userId);
      }
    }
    if (provider) {
      try {
        await provider.close({ timeoutMs: this.config.providerShutdownTimeoutMs });
      } catch {
        // Best-effort provider teardown.
      }
    }
    return true;
  }

  async cleanupByConnection(connectionId: string): Promise<void> {
    const streamId = this.byConnectionId.get(connectionId);
    if (streamId) {
      await this.cleanup(streamId);
    }
  }

  async clearAll(): Promise<TranscriptionStreamEntry[]> {
    const entries = [...this.byStreamId.values()];
    for (const entry of entries) {
      await this.cleanup(entry.streamId);
    }
    return entries;
  }

  size(): number {
    return this.byStreamId.size;
  }
}
