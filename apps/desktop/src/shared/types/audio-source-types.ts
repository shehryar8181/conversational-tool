export const AUDIO_SOURCE_KINDS = ['microphone', 'system', 'application'] as const;
export type AudioSourceKind = (typeof AUDIO_SOURCE_KINDS)[number];

export interface MicrophoneDeviceOption {
  readonly deviceId: string;
  readonly label: string;
}

export interface DesktopAudioApplicationSource {
  readonly id: string;
  readonly name: string;
}

export interface DesktopAudioSourceSnapshot {
  readonly kind: AudioSourceKind;
  readonly microphoneDeviceId: string | null;
  readonly applicationSourceId: string | null;
  readonly microphones: readonly MicrophoneDeviceOption[];
  readonly applications: readonly DesktopAudioApplicationSource[];
  readonly systemAudioSupported: boolean;
  readonly applicationAudioSupported: boolean;
  readonly applicationAudioNote: string;
  readonly errorMessage: string | null;
}

export const APPLICATION_AUDIO_UNSUPPORTED_NOTE =
  'Isolated per-application audio is not available through the current Electron capture APIs on this build. System audio captures all playback instead.';

export const INITIAL_AUDIO_SOURCE_SNAPSHOT: DesktopAudioSourceSnapshot = {
  kind: 'microphone',
  microphoneDeviceId: null,
  applicationSourceId: null,
  microphones: [],
  applications: [],
  systemAudioSupported: true,
  applicationAudioSupported: false,
  applicationAudioNote: APPLICATION_AUDIO_UNSUPPORTED_NOTE,
  errorMessage: null,
};
