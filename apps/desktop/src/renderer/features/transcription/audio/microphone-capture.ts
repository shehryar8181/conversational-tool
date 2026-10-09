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
  | { readonly type: 'error'; readonly phase: CapturePhase; readonly message: string };

export interface MicrophoneCaptureOptions {
  readonly getUserMedia?: typeof navigator.mediaDevices.getUserMedia;
  readonly audioContextFactory?: typeof AudioContext;
  readonly workletUrl?: string;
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
  private pendingPcm = new Uint8Array(0);
  private sequence = 0;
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
      stream = await getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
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
      const workletUrl = this.options.workletUrl ?? './pcm16-worklet.js';
      await context.audioWorklet.addModule(workletUrl);
      if (generation !== this.generation || this.stopped) {
        await this.teardownInternal();
        return;
      }

      const source = context.createMediaStreamSource(stream);
      const worklet = new AudioWorkletNode(context, 'pcm16-capture-processor');
      this.sourceNode = source;
      this.workletNode = worklet;

      worklet.port.onmessage = (event: MessageEvent) => {
        if (generation !== this.generation || this.phase !== 'recording') {
          return;
        }
        const data = event.data as { samples?: Float32Array; sampleRate?: number };
        if (!data.samples || typeof data.sampleRate !== 'number') {
          return;
        }
        const pcm = encodePcm16Chunk({
          samples: data.samples,
          sampleRateHz: data.sampleRate,
          channelCount: 1,
        });
        const split = splitPcm16Frames(this.pendingPcm, pcm, TRANSCRIPTION_BYTES_PER_CHUNK);
        this.pendingPcm = new Uint8Array(split.remainder);
        for (const frame of split.frames) {
          const sequence = this.sequence;
          this.sequence += 1;
          const copy = Uint8Array.from(frame).buffer;
          this.emit({ type: 'chunk', pcm16le: copy, sequence });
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
      // Do not connect to destination — avoid playback feedback.
      this.setPhase('recording');
    } catch {
      if (generation !== this.generation) {
        return;
      }
      await this.teardownInternal();
      this.setPhase('error');
      this.emit({
        type: 'error',
        phase: 'error',
        message: 'Microphone capture failed.',
      });
    }
  }

  async stop(): Promise<void> {
    this.generation += 1;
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

function stopTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // ignore
    }
  }
}
