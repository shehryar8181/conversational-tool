import { describe, expect, it, vi } from 'vitest';

import type { TranscriptionConfig } from '@project/config';
import {
  TRANSCRIPTION_AUDIO_ENCODING,
  TRANSCRIPTION_CHANNEL_COUNT,
  TRANSCRIPTION_SAMPLE_RATE_HZ,
} from '@project/realtime';

import { TranscriptionStreamRegistry } from './transcription-stream-registry.js';

const config: TranscriptionConfig = {
  enabled: true,
  provider: 'openai-realtime',
  openaiApiKey: 'test',
  openaiRealtimeUrl: 'wss://example.test/v1/realtime?intent=transcription',
  model: 'gpt-4o-mini-transcribe',
  maxStreamsPerUser: 1,
  maxGlobalStreams: 2,
  maxStreamDurationMs: 60_000,
  maxAudioBytesPerStream: 10_000,
  maxChunksPerWindow: 2,
  chunkRateWindowMs: 10_000,
  providerConnectTimeoutMs: 1_000,
  providerShutdownTimeoutMs: 1_000,
  maxPendingProviderBytes: 1_000,
  commitSilenceMs: 700,
};

describe('TranscriptionStreamRegistry', () => {
  it('enforces per-user concurrency and ordered chunks', async () => {
    const registry = new TranscriptionStreamRegistry(config);
    const entry = registry.register({
      streamId: '550e8400-e29b-41d4-a716-446655440020',
      connectionId: '550e8400-e29b-41d4-a716-446655440021',
      userId: 'user-1',
      audioFormat: {
        encoding: TRANSCRIPTION_AUDIO_ENCODING,
        sampleRateHz: TRANSCRIPTION_SAMPLE_RATE_HZ,
        channelCount: TRANSCRIPTION_CHANNEL_COUNT,
      },
    });
    registry.markReady(entry.streamId, {
      appendAudio: vi.fn(),
      commit: vi.fn(),
      close: vi.fn(async () => undefined),
    });

    expect(registry.canAccept('user-1').ok).toBe(false);
    expect(registry.recordChunk(entry.streamId, 0, 100)).toEqual({ ok: true });
    expect(registry.recordChunk(entry.streamId, 0, 100).ok).toBe(false);
    expect(registry.recordChunk(entry.streamId, 1, 100)).toEqual({ ok: true });
    expect(registry.recordChunk(entry.streamId, 2, 100).ok).toBe(false);

    await registry.cleanup(entry.streamId);
    expect(registry.size()).toBe(0);
  });
});
