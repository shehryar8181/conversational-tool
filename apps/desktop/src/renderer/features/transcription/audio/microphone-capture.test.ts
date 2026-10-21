import { afterEach, describe, expect, it, vi } from 'vitest';

import { MicrophoneCapture, resolveWorkletUrl } from './microphone-capture.js';

describe('resolveWorkletUrl', () => {
  it('resolves against the current page URL', () => {
    expect(resolveWorkletUrl('https://example.test/custom.js')).toBe(
      'https://example.test/custom.js',
    );
    const resolved = resolveWorkletUrl();
    expect(resolved.endsWith('pcm16-worklet.js')).toBe(true);
  });
});

describe('MicrophoneCapture graph setup', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resumes a suspended AudioContext and mute-connects the worklet', async () => {
    const track = {
      stop: vi.fn(),
      addEventListener: vi.fn(),
    };
    const stream = {
      getAudioTracks: () => [track],
      getVideoTracks: () => [],
      getTracks: () => [track],
      removeTrack: vi.fn(),
    };

    const port = { onmessage: null as ((event: MessageEvent) => void) | null };
    const workletNode = {
      port,
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const silentGain = {
      gain: { value: 1 },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const source = {
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const context = {
      state: 'suspended' as AudioContextState,
      sampleRate: 48_000,
      resume: vi.fn(async () => {
        context.state = 'running';
      }),
      close: vi.fn(async () => undefined),
      audioWorklet: {
        addModule: vi.fn(async () => undefined),
      },
      createMediaStreamSource: vi.fn(() => source),
      createGain: vi.fn(() => silentGain),
      destination: {},
    };

    const AudioContextMock = vi.fn(function AudioContextMock() {
      return context;
    }) as unknown as typeof AudioContext;

    vi.stubGlobal(
      'AudioWorkletNode',
      vi.fn(function AudioWorkletNodeMock() {
        return workletNode;
      }),
    );

    const capture = new MicrophoneCapture({
      getUserMedia: vi.fn(async () => stream as unknown as MediaStream),
      audioContextFactory: AudioContextMock,
      workletUrl: 'https://example.test/pcm16-worklet.js',
    });

    const phases: string[] = [];
    capture.subscribe((event) => {
      if (event.type === 'phase') {
        phases.push(event.phase);
      }
    });

    await capture.start();

    expect(context.resume).toHaveBeenCalled();
    expect(context.audioWorklet.addModule).toHaveBeenCalledWith(
      'https://example.test/pcm16-worklet.js',
    );
    expect(source.connect).toHaveBeenCalledWith(workletNode);
    expect(workletNode.connect).toHaveBeenCalledWith(silentGain);
    expect(silentGain.connect).toHaveBeenCalledWith(context.destination);
    expect(silentGain.gain.value).toBe(0);
    expect(phases).toContain('recording');

    await capture.stop();
    expect(track.stop).toHaveBeenCalled();
  });

  it('maps NotAllowedError to permission-denied and does not leave recording active', async () => {
    const capture = new MicrophoneCapture({
      getUserMedia: vi.fn(async () => {
        throw new DOMException('Permission denied', 'NotAllowedError');
      }),
    });

    const events: Array<{ type: string; phase?: string; message?: string }> = [];
    capture.subscribe((event) => {
      if (event.type === 'phase') {
        events.push({ type: 'phase', phase: event.phase });
      }
      if (event.type === 'error') {
        events.push({ type: 'error', phase: event.phase, message: event.message });
      }
    });

    await capture.start();

    expect(capture.getPhase()).toBe('permission-denied');
    expect(events.some((e) => e.type === 'error' && e.phase === 'permission-denied')).toBe(true);
    expect(events.some((e) => e.message === 'Microphone access was denied.')).toBe(true);
  });

  it('reports device-unavailable when the audio track ends mid-session and stops capture', async () => {
    let endedHandler: (() => void) | undefined;
    const track = {
      stop: vi.fn(),
      addEventListener: vi.fn((event: string, handler: () => void) => {
        if (event === 'ended') {
          endedHandler = handler;
        }
      }),
    };
    const stream = {
      getAudioTracks: () => [track],
      getVideoTracks: () => [],
      getTracks: () => [track],
      removeTrack: vi.fn(),
    };

    const port = { onmessage: null as ((event: MessageEvent) => void) | null };
    const workletNode = {
      port,
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const silentGain = {
      gain: { value: 1 },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const source = {
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const context = {
      state: 'running' as AudioContextState,
      sampleRate: 48_000,
      resume: vi.fn(async () => undefined),
      close: vi.fn(async () => undefined),
      audioWorklet: {
        addModule: vi.fn(async () => undefined),
      },
      createMediaStreamSource: vi.fn(() => source),
      createGain: vi.fn(() => silentGain),
      destination: {},
    };
    const AudioContextMock = vi.fn(function AudioContextMock() {
      return context;
    }) as unknown as typeof AudioContext;

    vi.stubGlobal(
      'AudioWorkletNode',
      vi.fn(function AudioWorkletNodeMock() {
        return workletNode;
      }),
    );

    const capture = new MicrophoneCapture({
      getUserMedia: vi.fn(async () => stream as unknown as MediaStream),
      audioContextFactory: AudioContextMock,
      workletUrl: 'https://example.test/pcm16-worklet.js',
    });

    const errors: string[] = [];
    capture.subscribe((event) => {
      if (event.type === 'error') {
        errors.push(event.message);
      }
    });

    await capture.start();
    expect(capture.getPhase()).toBe('recording');
    expect(endedHandler).toBeTypeOf('function');

    endedHandler!();
    await vi.waitFor(() => {
      expect(capture.getPhase()).toBe('idle');
    });
    expect(errors).toContain('The microphone was disconnected.');
    expect(track.stop).toHaveBeenCalled();
  });

  it('ignores a second overlapping start while already recording', async () => {
    const track = {
      stop: vi.fn(),
      addEventListener: vi.fn(),
    };
    const stream = {
      getAudioTracks: () => [track],
      getVideoTracks: () => [],
      getTracks: () => [track],
      removeTrack: vi.fn(),
    };
    const getUserMedia = vi.fn(async () => stream as unknown as MediaStream);
    const port = { onmessage: null as ((event: MessageEvent) => void) | null };
    const workletNode = {
      port,
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const silentGain = {
      gain: { value: 1 },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const source = {
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const context = {
      state: 'running' as AudioContextState,
      sampleRate: 48_000,
      resume: vi.fn(async () => undefined),
      close: vi.fn(async () => undefined),
      audioWorklet: {
        addModule: vi.fn(async () => undefined),
      },
      createMediaStreamSource: vi.fn(() => source),
      createGain: vi.fn(() => silentGain),
      destination: {},
    };
    const AudioContextMock = vi.fn(function AudioContextMock() {
      return context;
    }) as unknown as typeof AudioContext;
    vi.stubGlobal(
      'AudioWorkletNode',
      vi.fn(function AudioWorkletNodeMock() {
        return workletNode;
      }),
    );

    const capture = new MicrophoneCapture({
      getUserMedia,
      audioContextFactory: AudioContextMock,
      workletUrl: 'https://example.test/pcm16-worklet.js',
    });

    await capture.start();
    await capture.start();

    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(capture.getPhase()).toBe('recording');
    capture.dispose();
    expect(capture.getPhase()).toBe('idle');
  });
});
