/**
 * Lightweight client-side speech-end detector for gpt-live-transcribe.
 * Uses adaptive RMS energy; safe for continuous silent PCM frames that would
 * otherwise keep resetting a naive trailing-silence timer forever.
 */

export type SpeechEndCommitReason = 'silence' | 'max_turn';

export interface ClientSpeechEndConfig {
  /** Trailing silence before committing a turn (ms). */
  readonly commitSilenceMs: number;
  /** Minimum observed speech before a silence commit is allowed (ms). */
  readonly minSpeechMs: number;
  /** Safety cap for a single continuous speech turn (ms). */
  readonly maxTurnMs: number;
}

export interface ClientSpeechEndState {
  speechActive: boolean;
  speechStartedAtMs: number | null;
  lastSpeechAtMs: number | null;
  /** EMA of quiet-frame energy for adaptive thresholding. */
  noiseFloor: number;
  /** Accumulated speech duration in the current open turn (ms). */
  speechMsInTurn: number;
}

export type ClientSpeechEndDecision =
  | { readonly action: 'none'; readonly state: ClientSpeechEndState }
  | {
      readonly action: 'commit';
      readonly reason: SpeechEndCommitReason;
      readonly msSinceSpeechEnd: number;
      readonly state: ClientSpeechEndState;
    };

const MIN_SPEECH_ENERGY = 55;
const NOISE_EMA = 0.08;
/** Enter speech when energy exceeds noise × this ratio. */
const SPEECH_ENTER_RATIO = 3.2;
/** Exit speech only when energy falls below noise × this lower ratio (hysteresis). */
const SPEECH_EXIT_RATIO = 2.2;

export function createClientSpeechEndState(): ClientSpeechEndState {
  return {
    speechActive: false,
    speechStartedAtMs: null,
    lastSpeechAtMs: null,
    noiseFloor: 25,
    speechMsInTurn: 0,
  };
}

/** Mean absolute PCM16 sample energy for a mono little-endian frame. */
export function pcm16AvgAbsEnergy(pcm16le: Buffer): number {
  if (pcm16le.length < 2) {
    return 0;
  }
  let energy = 0;
  const samples = Math.floor(pcm16le.length / 2);
  for (let i = 0; i + 1 < pcm16le.length; i += 2) {
    energy += Math.abs(pcm16le.readInt16LE(i));
  }
  return energy / samples;
}

export function observeClientSpeechEnd(input: {
  readonly state: ClientSpeechEndState;
  readonly config: ClientSpeechEndConfig;
  readonly energy: number;
  readonly nowMs: number;
  /** Approximate duration represented by this audio chunk (ms). */
  readonly chunkDurationMs: number;
}): ClientSpeechEndDecision {
  const next: ClientSpeechEndState = { ...input.state };
  const enterThreshold = Math.max(MIN_SPEECH_ENERGY, next.noiseFloor * SPEECH_ENTER_RATIO);
  const exitThreshold = Math.max(MIN_SPEECH_ENERGY * 0.7, next.noiseFloor * SPEECH_EXIT_RATIO);
  const isSpeech = next.speechActive
    ? input.energy >= exitThreshold
    : input.energy >= enterThreshold;

  if (!isSpeech) {
    next.noiseFloor = next.noiseFloor * (1 - NOISE_EMA) + input.energy * NOISE_EMA;
  }

  if (isSpeech) {
    if (!next.speechActive) {
      next.speechActive = true;
      next.speechStartedAtMs = input.nowMs;
      next.speechMsInTurn = 0;
    }
    next.lastSpeechAtMs = input.nowMs;
    next.speechMsInTurn += Math.max(0, input.chunkDurationMs);

    if (
      next.speechStartedAtMs !== null &&
      input.nowMs - next.speechStartedAtMs >= input.config.maxTurnMs
    ) {
      const reset = createClientSpeechEndState();
      reset.noiseFloor = next.noiseFloor;
      return {
        action: 'commit',
        reason: 'max_turn',
        msSinceSpeechEnd: 0,
        state: reset,
      };
    }
    return { action: 'none', state: next };
  }

  if (!next.speechActive || next.lastSpeechAtMs === null) {
    return { action: 'none', state: next };
  }

  const msSinceSpeechEnd = input.nowMs - next.lastSpeechAtMs;
  if (
    msSinceSpeechEnd >= input.config.commitSilenceMs &&
    next.speechMsInTurn >= input.config.minSpeechMs
  ) {
    const reset = createClientSpeechEndState();
    reset.noiseFloor = next.noiseFloor;
    return {
      action: 'commit',
      reason: 'silence',
      msSinceSpeechEnd,
      state: reset,
    };
  }

  return { action: 'none', state: next };
}
