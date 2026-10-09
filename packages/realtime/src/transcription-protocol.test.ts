import { describe, expect, it } from 'vitest';

import {
  TRANSCRIPTION_AUDIO_ENCODING,
  TRANSCRIPTION_CHANNEL_COUNT,
  TRANSCRIPTION_SAMPLE_RATE_HZ,
} from './audio-constants.js';
import {
  createAudioChunkMessage,
  createTranscriptionStartMessage,
  createTranscriptionStopMessage,
  decodeAudioBase64,
  parseClientToServerMessage,
  parseServerToClientMessage,
  serializeRealtimeMessage,
  createTranscriptionReadyMessage,
  createTranscriptPartialMessage,
  createTranscriptFinalMessage,
  createTranscriptionStoppedMessage,
  createTranscriptionErrorMessage,
} from './serialize.js';

const STREAM_ID = '550e8400-e29b-41d4-a716-446655440010';
const CONNECTION_ID = '550e8400-e29b-41d4-a716-446655440011';

describe('transcription protocol messages', () => {
  it('round-trips start / chunk / stop', () => {
    const start = createTranscriptionStartMessage({
      streamId: STREAM_ID,
      audioFormat: {
        encoding: TRANSCRIPTION_AUDIO_ENCODING,
        sampleRateHz: TRANSCRIPTION_SAMPLE_RATE_HZ,
        channelCount: TRANSCRIPTION_CHANNEL_COUNT,
      },
      languageHint: 'en',
    });
    const chunk = createAudioChunkMessage({
      streamId: STREAM_ID,
      sequence: 0,
      encoding: TRANSCRIPTION_AUDIO_ENCODING,
      sampleRateHz: TRANSCRIPTION_SAMPLE_RATE_HZ,
      channelCount: TRANSCRIPTION_CHANNEL_COUNT,
      audioBase64: Buffer.alloc(100).toString('base64'),
    });
    const stop = createTranscriptionStopMessage({
      streamId: STREAM_ID,
      requestId: '550e8400-e29b-41d4-a716-446655440012',
    });

    expect(parseClientToServerMessage(serializeRealtimeMessage(start)).ok).toBe(true);
    expect(parseClientToServerMessage(serializeRealtimeMessage(chunk)).ok).toBe(true);
    expect(parseClientToServerMessage(serializeRealtimeMessage(stop)).ok).toBe(true);
  });

  it('rejects invalid language hints and encodings', () => {
    const start = createTranscriptionStartMessage({
      streamId: STREAM_ID,
      audioFormat: {
        encoding: TRANSCRIPTION_AUDIO_ENCODING,
        sampleRateHz: TRANSCRIPTION_SAMPLE_RATE_HZ,
        channelCount: TRANSCRIPTION_CHANNEL_COUNT,
      },
    });
    expect(
      parseClientToServerMessage(
        JSON.stringify({
          ...start,
          payload: { ...start.payload, languageHint: 'english!' },
        }),
      ).ok,
    ).toBe(false);

    const chunk = createAudioChunkMessage({
      streamId: STREAM_ID,
      sequence: 0,
      encoding: TRANSCRIPTION_AUDIO_ENCODING,
      sampleRateHz: TRANSCRIPTION_SAMPLE_RATE_HZ,
      channelCount: TRANSCRIPTION_CHANNEL_COUNT,
      audioBase64: 'AAAA',
    });
    expect(
      parseClientToServerMessage(
        JSON.stringify({
          ...chunk,
          payload: { ...chunk.payload, sampleRateHz: 16_000 },
        }),
      ).ok,
    ).toBe(false);
  });

  it('rejects malformed base64 at decode time', () => {
    expect(decodeAudioBase64('@@@', 100).ok).toBe(false);
    const huge = Buffer.alloc(20_000).toString('base64');
    const result = decodeAudioBase64(huge, 100);
    expect(result.ok).toBe(false);
  });

  it('round-trips server transcription events', () => {
    const messages = [
      createTranscriptionReadyMessage({
        streamId: STREAM_ID,
        connectionId: CONNECTION_ID,
        audioFormat: {
          encoding: TRANSCRIPTION_AUDIO_ENCODING,
          sampleRateHz: TRANSCRIPTION_SAMPLE_RATE_HZ,
          channelCount: TRANSCRIPTION_CHANNEL_COUNT,
        },
      }),
      createTranscriptPartialMessage({
        streamId: STREAM_ID,
        segmentId: 'seg-1',
        revision: 1,
        text: 'hello',
      }),
      createTranscriptFinalMessage({
        streamId: STREAM_ID,
        segmentId: 'seg-1',
        revision: 2,
        text: 'hello world',
        language: 'en',
      }),
      createTranscriptionStoppedMessage({
        streamId: STREAM_ID,
        reason: 'client-stop',
        incomplete: false,
      }),
      createTranscriptionErrorMessage('TRANSCRIPTION_RATE_LIMITED', { streamId: STREAM_ID }),
    ];

    for (const message of messages) {
      const parsed = parseServerToClientMessage(serializeRealtimeMessage(message));
      expect(parsed.ok).toBe(true);
    }
  });
});
