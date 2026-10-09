import { TRANSCRIPTION_CHANNEL_COUNT, TRANSCRIPTION_SAMPLE_RATE_HZ } from './audio-constants.js';

/**
 * Convert Float32 samples in [-1, 1] to little-endian PCM16 with clipping.
 */
export function floatToPcm16le(samples: Float32Array): Uint8Array {
  const buffer = new Uint8Array(samples.length * 2);
  const view = new DataView(buffer.buffer);
  for (let i = 0; i < samples.length; i += 1) {
    const clipped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    const int16 = clipped < 0 ? Math.round(clipped * 0x8000) : Math.round(clipped * 0x7fff);
    view.setInt16(i * 2, int16, true);
  }
  return buffer;
}

/**
 * Linear resample mono Float32 audio from `sourceRateHz` to 24 kHz.
 * Deterministic and suitable for unit tests with known sample counts.
 */
export function resampleLinearMono(
  input: Float32Array,
  sourceRateHz: number,
  targetRateHz: number = TRANSCRIPTION_SAMPLE_RATE_HZ,
): Float32Array {
  if (sourceRateHz <= 0 || targetRateHz <= 0) {
    throw new Error('Sample rates must be positive.');
  }
  if (input.length === 0) {
    return new Float32Array(0);
  }
  if (sourceRateHz === targetRateHz) {
    return Float32Array.from(input);
  }

  const outputLength = Math.max(1, Math.round((input.length * targetRateHz) / sourceRateHz));
  const output = new Float32Array(outputLength);
  const ratio = sourceRateHz / targetRateHz;

  for (let i = 0; i < outputLength; i += 1) {
    const srcIndex = i * ratio;
    const left = Math.floor(srcIndex);
    const right = Math.min(left + 1, input.length - 1);
    const frac = srcIndex - left;
    const a = input[left] ?? 0;
    const b = input[right] ?? 0;
    output[i] = a + (b - a) * frac;
  }
  return output;
}

/**
 * Downmix interleaved Float32 to mono by averaging channels.
 */
export function downmixToMono(interleaved: Float32Array, channelCount: number): Float32Array {
  if (channelCount <= 0) {
    throw new Error('channelCount must be positive.');
  }
  if (channelCount === TRANSCRIPTION_CHANNEL_COUNT) {
    return Float32Array.from(interleaved);
  }
  const frames = Math.floor(interleaved.length / channelCount);
  const mono = new Float32Array(frames);
  for (let i = 0; i < frames; i += 1) {
    let sum = 0;
    for (let ch = 0; ch < channelCount; ch += 1) {
      sum += interleaved[i * channelCount + ch] ?? 0;
    }
    mono[i] = sum / channelCount;
  }
  return mono;
}

/**
 * Convert capture-rate Float32 frames to canonical PCM16 @ 24 kHz mono chunks.
 */
export function encodePcm16Chunk(input: {
  readonly samples: Float32Array;
  readonly sampleRateHz: number;
  readonly channelCount: number;
}): Uint8Array {
  const mono =
    input.channelCount === 1 ? input.samples : downmixToMono(input.samples, input.channelCount);
  const resampled = resampleLinearMono(mono, input.sampleRateHz, TRANSCRIPTION_SAMPLE_RATE_HZ);
  return floatToPcm16le(resampled);
}

function concatUint8(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/**
 * Split a continuous PCM16 buffer into fixed-size frames without dropping samples.
 * Remainder bytes (incomplete sample pairs) are returned for the next call.
 */
export function splitPcm16Frames(
  pending: Uint8Array,
  incoming: Uint8Array,
  frameBytes: number,
): { frames: Uint8Array[]; remainder: Uint8Array } {
  if (frameBytes <= 0 || frameBytes % 2 !== 0) {
    throw new Error('frameBytes must be a positive even number.');
  }
  const combined = concatUint8(pending, incoming);
  const frames: Uint8Array[] = [];
  let offset = 0;
  while (offset + frameBytes <= combined.length) {
    frames.push(combined.subarray(offset, offset + frameBytes));
    offset += frameBytes;
  }
  return {
    frames,
    remainder: combined.subarray(offset),
  };
}

/** Encode Uint8Array bytes as standard base64 (browser + Node). */
export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}
