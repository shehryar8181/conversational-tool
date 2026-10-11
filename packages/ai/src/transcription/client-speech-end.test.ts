import { describe, expect, it } from 'vitest';

import {
  createClientSpeechEndState,
  observeClientSpeechEnd,
  pcm16AvgAbsEnergy,
} from './client-speech-end.js';

function pcmTone(samples: number, amplitude: number): Buffer {
  const buffer = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i += 1) {
    buffer.writeInt16LE(amplitude, i * 2);
  }
  return buffer;
}

describe('client-speech-end', () => {
  it('measures average absolute PCM16 energy', () => {
    expect(pcm16AvgAbsEnergy(pcmTone(4, 100))).toBe(100);
    expect(pcm16AvgAbsEnergy(Buffer.alloc(0))).toBe(0);
  });

  it('commits after trailing silence even when silent chunks keep arriving', () => {
    let state = createClientSpeechEndState();
    const config = {
      commitSilenceMs: 700,
      minSpeechMs: 200,
      maxTurnMs: 30_000,
    };

    // ~300 ms of speech in 100 ms chunks.
    for (let i = 0; i < 3; i += 1) {
      const decision = observeClientSpeechEnd({
        state,
        config,
        energy: 400,
        nowMs: 1_000 + i * 100,
        chunkDurationMs: 100,
      });
      expect(decision.action).toBe('none');
      state = decision.state;
    }
    expect(state.speechActive).toBe(true);

    // Continuous silent frames used to reset a naive timer forever.
    let committed = false;
    for (let i = 0; i < 12; i += 1) {
      const decision = observeClientSpeechEnd({
        state,
        config,
        energy: 10,
        nowMs: 1_300 + i * 100,
        chunkDurationMs: 100,
      });
      state = decision.state;
      if (decision.action === 'commit') {
        committed = true;
        expect(decision.reason).toBe('silence');
        expect(decision.msSinceSpeechEnd).toBeGreaterThanOrEqual(700);
        break;
      }
    }
    expect(committed).toBe(true);
    expect(state.speechActive).toBe(false);
  });

  it('does not commit before the minimum speech duration', () => {
    let state = createClientSpeechEndState();
    const config = {
      commitSilenceMs: 400,
      minSpeechMs: 250,
      maxTurnMs: 30_000,
    };
    const speech = observeClientSpeechEnd({
      state,
      config,
      energy: 500,
      nowMs: 0,
      chunkDurationMs: 50,
    });
    state = speech.state;
    const earlySilence = observeClientSpeechEnd({
      state,
      config,
      energy: 5,
      nowMs: 500,
      chunkDurationMs: 100,
    });
    expect(earlySilence.action).toBe('none');
  });

  it('cancels an end-candidate when speech resumes before silence confirms', () => {
    let state = createClientSpeechEndState();
    const config = {
      commitSilenceMs: 1_000,
      minSpeechMs: 200,
      maxTurnMs: 30_000,
    };

    for (let i = 0; i < 3; i += 1) {
      const decision = observeClientSpeechEnd({
        state,
        config,
        energy: 400,
        nowMs: 1_000 + i * 100,
        chunkDurationMs: 100,
      });
      state = decision.state;
    }

    // Short internal pause — below trailing-silence threshold.
    for (let i = 0; i < 4; i += 1) {
      const decision = observeClientSpeechEnd({
        state,
        config,
        energy: 8,
        nowMs: 1_300 + i * 100,
        chunkDurationMs: 100,
      });
      expect(decision.action).toBe('none');
      state = decision.state;
    }
    expect(state.speechActive).toBe(true);

    // Speech resumes — pending silence candidate is abandoned.
    const resumed = observeClientSpeechEnd({
      state,
      config,
      energy: 450,
      nowMs: 1_800,
      chunkDurationMs: 100,
    });
    expect(resumed.action).toBe('none');
    state = resumed.state;
    expect(state.lastSpeechAtMs).toBe(1_800);

    // Full trailing silence after the resumed speech.
    let committed = false;
    for (let i = 0; i < 14; i += 1) {
      const decision = observeClientSpeechEnd({
        state,
        config,
        energy: 8,
        nowMs: 1_900 + i * 100,
        chunkDurationMs: 100,
      });
      state = decision.state;
      if (decision.action === 'commit') {
        committed = true;
        expect(decision.msSinceSpeechEnd).toBeGreaterThanOrEqual(1_000);
        break;
      }
    }
    expect(committed).toBe(true);
  });

  it('force-commits a long continuous turn', () => {
    let state = createClientSpeechEndState();
    const config = {
      commitSilenceMs: 700,
      minSpeechMs: 250,
      maxTurnMs: 1_000,
    };
    let decision = observeClientSpeechEnd({
      state,
      config,
      energy: 500,
      nowMs: 0,
      chunkDurationMs: 100,
    });
    state = decision.state;
    decision = observeClientSpeechEnd({
      state,
      config,
      energy: 500,
      nowMs: 1_050,
      chunkDurationMs: 100,
    });
    expect(decision.action).toBe('commit');
    if (decision.action === 'commit') {
      expect(decision.reason).toBe('max_turn');
    }
  });
});
