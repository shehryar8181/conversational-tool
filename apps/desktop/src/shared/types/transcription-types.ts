import type {
  CapturePhase,
  TranscriptionClientPhase,
  TranscriptionErrorCode,
} from '@project/realtime';

export interface TranscriptSegmentView {
  readonly segmentId: string;
  readonly text: string;
  readonly revision: number;
  readonly isFinal: boolean;
  readonly language?: string;
}

export interface DesktopTranscriptionSnapshot {
  readonly capturePhase: CapturePhase;
  readonly streamPhase: TranscriptionClientPhase;
  readonly streamId: string | null;
  readonly recording: boolean;
  readonly errorCode: TranscriptionErrorCode | null;
  readonly errorMessage: string | null;
  readonly segments: readonly TranscriptSegmentView[];
  readonly partialText: string | null;
}

export const INITIAL_TRANSCRIPTION_SNAPSHOT: DesktopTranscriptionSnapshot = {
  capturePhase: 'idle',
  streamPhase: 'idle',
  streamId: null,
  recording: false,
  errorCode: null,
  errorMessage: null,
  segments: [],
  partialText: null,
};

export interface TranscriptionStartRequest {
  readonly streamId: string;
  readonly languageHint?: string;
}

export interface TranscriptionAudioChunkRequest {
  readonly streamId: string;
  readonly sequence: number;
  readonly audioBase64: string;
}

export interface TranscriptionStopRequest {
  readonly streamId: string;
  readonly requestId: string;
}
