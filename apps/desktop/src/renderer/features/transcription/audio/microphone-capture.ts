import {
  TRANSCRIPTION_BYTES_PER_CHUNK,
  encodePcm16Chunk,
  splitPcm16Frames,
  type CapturePhase,
} from '@project/realtime/browser';

export type MicrophoneCaptureListener = (event: MicrophoneCaptureEvent) => void;

export type MicrophoneCaptureEvent =
  | { readonly type: 'phase'; readonly phase: CapturePhase }
  | { readonly type: 'chunk'; readonly pcm16le: ArrayBuffer; readonly sequence: number }
  | { readonly type: 'error'; readonly phase: CapturePhase; readonly message: string }
  | {
      readonly type: 'diagnostics';
      readonly captureSampleRateHz: number;
      readonly outputSampleRateHz: number;
      readonly framesEmitted: number;
      readonly bytesEmitted: number;
    };

export interface MicrophoneCaptureOptions {
  readonly getUserMedia?: typeof navigator.mediaDevices.getUserMedia;
  readonly audioContextFactory?: typeof AudioContext;
  readonly workletUrl?: string;
  /** Preferred microphone device id when capturing microphone input. */
  readonly deviceId?: string | null;
  /** Optional stream factory for system/loopback capture paths. */
  readonly acquireStream?: () => Promise<MediaStream>;
}

/**
 * Renderer-side microphone capture → canonical PCM16 @ 24 kHz mono frames.
 * Does not start until `start()` is called after explicit user consent.
 */
export class MicrophoneCapture {
  private phase: CapturePhase = 'idle';
  private readonly listeners = new Set<MicrophoneCaptureListener>();
  private generation = 0;
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private silentGain: GainNode | null = null;
  private pendingPcm = new Uint8Array(0);
  private sequence = 0;
  private framesEmitted = 0;
  private bytesEmitted = 0;
  private captureSampleRateHz = 0;
  private stopped = false;

  constructor(private readonly options: MicrophoneCaptureOptions = {}) {}

  getPhase(): CapturePhase {
    return this.phase;
  }

  subscribe(listener: MicrophoneCaptureListener): () => void {
    this.listeners.add(listener);
    listener({ type: 'phase', phase: this.phase });
    return () => {
      this.listeners.delete(listener);
    };
  }

  async start(): Promise<void> {
    if (this.stopped) {
      return;
    }
    if (
      this.phase === 'requesting-permission' ||
      this.phase === 'starting' ||
      this.phase === 'recording'
    ) {
      return;
    }

    const generation = ++this.generation;
    this.sequence = 0;
    this.framesEmitted = 0;
    this.bytesEmitted = 0;
    this.captureSampleRateHz = 0;
    this.pendingPcm = new Uint8Array(0);
    this.setPhase('requesting-permission');

    const getUserMedia =
      this.options.getUserMedia ??
      (typeof navigator !== 'undefined'
        ? navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices)
        : undefined);

    if (!getUserMedia) {
      this.setPhase('device-unavailable');
      this.emit({
        type: 'error',
        phase: 'device-unavailable',
        message: 'No microphone is available.',
      });
      return;
    }

    let stream: MediaStream;
    try {
      if (this.options.acquireStream) {
        stream = await this.options.acquireStream();
      } else {
        stream = await getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            ...(this.options.deviceId ? { deviceId: { exact: this.options.deviceId } } : {}),
          },
          video: false,
        });
      }
      // Display-capture APIs may attach a video track; never keep or process it.
      for (const track of stream.getVideoTracks()) {
        track.stop();
        stream.removeTrack(track);
      }
      if (stream.getAudioTracks().length === 0) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        this.setPhase('device-unavailable');
        this.emit({
          type: 'error',
          phase: 'device-unavailable',
          message: 'No audio track is available from the selected source.',
        });
        return;
      }
    } catch (error) {
      if (generation !== this.generation) {
        return;
      }
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        this.setPhase('permission-denied');
        this.emit({
          type: 'error',
          phase: 'permission-denied',
          message: 'Microphone access was denied.',
        });
        return;
      }
      this.setPhase('device-unavailable');
      this.emit({
        type: 'error',
        phase: 'device-unavailable',
        message: 'No microphone is available.',
      });
      return;
    }

    if (generation !== this.generation || this.stopped) {
      stopTracks(stream);
      return;
    }

    this.setPhase('starting');
    this.mediaStream = stream;

    try {
      const AudioContextImpl = this.options.audioContextFactory ?? AudioContext;
      const context = new AudioContextImpl();
      this.audioContext = context;

      // Chromium/Electron often starts contexts suspended until explicitly resumed.
      if (context.state === 'suspended') {
        await context.resume();
      }

      const workletUrl = resolveWorkletUrl(this.options.workletUrl);
      await context.audioWorklet.addModule(workletUrl);
      if (generation !== this.generation || this.stopped) {
        await this.teardownInternal();
        return;
      }

      const source = context.createMediaStreamSource(stream);
      const worklet = new AudioWorkletNode(context, 'pcm16-capture-processor');
      // Keep the worklet in the running audio graph without audible feedback.
      const silentGain = context.createGain();
      silentGain.gain.value = 0;
      this.sourceNode = source;
      this.workletNode = worklet;
      this.silentGain = silentGain;
      this.captureSampleRateHz = context.sampleRate;

      worklet.port.onmessage = (event: MessageEvent) => {
        if (generation !== this.generation || this.phase !== 'recording') {
          return;
        }
        const data = event.data as { samples?: Float32Array; sampleRate?: number };
        if (!data.samples || typeof data.sampleRate !== 'number') {
          return;
        }
        this.captureSampleRateHz = data.sampleRate;
        const pcm = encodePcm16Chunk({
          samples: data.samples,
          sampleRateHz: data.sampleRate,
          channelCount: 1,
        });
        const split = splitPcm16Frames(this.pendingPcm, pcm, TRANSCRIPTION_BYTES_PER_CHUNK);
        this.pendingPcm = new Uint8Array(split.remainder);
        for (const frame of split.frames) {
          this.emitChunk(frame);
        }
      };

      stream.getAudioTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          if (generation !== this.generation) {
            return;
          }
          this.setPhase('device-unavailable');
          this.emit({
            type: 'error',
            phase: 'device-unavailable',
            message: 'The microphone was disconnected.',
          });
          void this.stop();
        });
      });

      source.connect(worklet);
      worklet.connect(silentGain);
      silentGain.connect(context.destination);

      if (context.state === 'suspended') {
        await context.resume();
      }

      this.setPhase('recording');
      this.emitDiagnostics();
    } catch (error) {
      if (generation !== this.generation) {
        return;
      }
      await this.teardownInternal();
      this.setPhase('error');
      const detail =
        error instanceof Error && /worklet|addModule|fetch|load/i.test(error.message)
          ? 'Microphone audio processor failed to load.'
          : 'Microphone capture failed.';
      this.emit({
        type: 'error',
        phase: 'error',
        message: detail,
      });
    }
  }

  async stop(): Promise<void> {
    this.generation += 1;
    if (this.phase === 'recording' && this.pendingPcm.length >= 2) {
      // Flush complete PCM16 sample pairs so trailing speech is not discarded.
      const usable = this.pendingPcm.length - (this.pendingPcm.length % 2);
      if (usable > 0) {
        this.emitChunk(this.pendingPcm.subarray(0, usable));
      }
      this.pendingPcm = new Uint8Array(0);
      this.emitDiagnostics();
    }
    if (this.phase === 'idle' || this.phase === 'stopping') {
      await this.teardownInternal();
      this.setPhase('idle');
      return;
    }
    this.setPhase('stopping');
    await this.teardownInternal();
    this.setPhase('idle');
  }

  dispose(): void {
    this.stopped = true;
    this.generation += 1;
    void this.teardownInternal();
    this.listeners.clear();
    this.phase = 'idle';
  }

  private emitChunk(frame: Uint8Array): void {
    const sequence = this.sequence;
    this.sequence += 1;
    this.framesEmitted += 1;
    this.bytesEmitted += frame.byteLength;
    const copy = Uint8Array.from(frame);
    this.emit({ type: 'chunk', pcm16le: copy.buffer, sequence });
    if (this.framesEmitted === 1 || this.framesEmitted % 50 === 0) {
      this.emitDiagnostics();
    }
  }

  private emitDiagnostics(): void {
    this.emit({
      type: 'diagnostics',
      captureSampleRateHz: this.captureSampleRateHz,
      outputSampleRateHz: 24_000,
      framesEmitted: this.framesEmitted,
      bytesEmitted: this.bytesEmitted,
    });
  }

  private async teardownInternal(): Promise<void> {
    this.pendingPcm = new Uint8Array(0);
    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch {
        // ignore
      }
      this.workletNode = null;
    }
    if (this.silentGain) {
      try {
        this.silentGain.disconnect();
      } catch {
        // ignore
      }
      this.silentGain = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }
    if (this.mediaStream) {
      stopTracks(this.mediaStream);
      this.mediaStream = null;
    }
    if (this.audioContext) {
      try {
        await this.audioContext.close();
      } catch {
        // ignore
      }
      this.audioContext = null;
    }
  }

  private setPhase(phase: CapturePhase): void {
    this.phase = phase;
    this.emit({ type: 'phase', phase });
  }

  private emit(event: MicrophoneCaptureEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}

export function resolveWorkletUrl(override?: string): string {
  if (override) {
    return override;
  }
  if (typeof window !== 'undefined' && window.location?.href) {
    try {
      return new URL('pcm16-worklet.js', window.location.href).href;
    } catch {
      // Fall through to relative path.
    }
  }
  return './pcm16-worklet.js';
}

function stopTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // ignore
    }
  }
}
