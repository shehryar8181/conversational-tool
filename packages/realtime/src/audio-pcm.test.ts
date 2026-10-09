import { describe, expect, it } from 'vitest';

import { TRANSCRIPTION_BYTES_PER_CHUNK, TRANSCRIPTION_SAMPLE_RATE_HZ } from './audio-constants.js';
import {
  bytesToBase64,
  downmixToMono,
  encodePcm16Chunk,
  floatToPcm16le,
  resampleLinearMono,
  splitPcm16Frames,
} from './audio-pcm.js';

describe('audio pcm helpers', () => {
  it('clips and encodes float samples to PCM16 LE', () => {
    const pcm = floatToPcm16le(new Float32Array([0, 1, -1, 2, -2]));
    expect(pcm.length).toBe(10);
    const view = new DataView(pcm.buffer);
    expect(view.getInt16(0, true)).toBe(0);
    expect(view.getInt16(2, true)).toBe(0x7fff);
    expect(view.getInt16(4, true)).toBe(-0x8000);
    expect(view.getInt16(6, true)).toBe(0x7fff);
    expect(view.getInt16(8, true)).toBe(-0x8000);
  });

  it('resamples with deterministic sample counts', () => {
    const input = new Float32Array(48_000);
    for (let i = 0; i < input.length; i += 1) {
      input[i] = Math.sin((2 * Math.PI * 440 * i) / 48_000);
    }
    const output = resampleLinearMono(input, 48_000, TRANSCRIPTION_SAMPLE_RATE_HZ);
    expect(output.length).toBe(TRANSCRIPTION_SAMPLE_RATE_HZ);
  });

  it('downmixes stereo to mono', () => {
    const stereo = new Float32Array([1, -1, 0.5, -0.5]);
    expect(Array.from(downmixToMono(stereo, 2))).toEqual([0, 0]);
  });

  it('encodes capture frames to 24 kHz PCM16', () => {
    const samples = new Float32Array(4_800);
    samples.fill(0.25);
    const pcm = encodePcm16Chunk({
      samples,
      sampleRateHz: 48_000,
      channelCount: 1,
    });
    expect(pcm.length).toBe(TRANSCRIPTION_SAMPLE_RATE_HZ * 0.1 * 2);
  });

  it('splits frames without dropping sample bytes', () => {
    const first = new Uint8Array(100);
    const second = new Uint8Array(TRANSCRIPTION_BYTES_PER_CHUNK);
    second.fill(7);
    const split = splitPcm16Frames(first, second, TRANSCRIPTION_BYTES_PER_CHUNK);
    expect(split.frames).toHaveLength(1);
    expect(split.frames[0]?.length).toBe(TRANSCRIPTION_BYTES_PER_CHUNK);
    expect(split.remainder.length).toBe(100);
  });

  it('encodes base64 for transport', () => {
    expect(bytesToBase64(new Uint8Array([0, 1, 2]))).toBe(
      Buffer.from([0, 1, 2]).toString('base64'),
    );
  });
});
