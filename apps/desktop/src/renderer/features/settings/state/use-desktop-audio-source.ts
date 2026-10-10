import { useCallback, useEffect, useMemo, useState } from 'react';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import {
  APPLICATION_AUDIO_UNSUPPORTED_NOTE,
  INITIAL_AUDIO_SOURCE_SNAPSHOT,
  type AudioSourceKind,
  type DesktopAudioSourceSnapshot,
  type MicrophoneDeviceOption,
} from '../../../../shared/types/audio-source-types.js';

export interface UseDesktopAudioSourceOptions {
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
}

async function listMicrophones(): Promise<MicrophoneDeviceOption[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((device) => device.kind === 'audioinput')
    .map((device, index) => ({
      deviceId: device.deviceId,
      label: device.label || `Microphone ${index + 1}`,
    }));
}

export function useDesktopAudioSource({ api, authenticated }: UseDesktopAudioSourceOptions) {
  const [snapshot, setSnapshot] = useState<DesktopAudioSourceSnapshot>(
    INITIAL_AUDIO_SOURCE_SNAPSHOT,
  );

  const refresh = useCallback(async () => {
    if (!authenticated) {
      setSnapshot(INITIAL_AUDIO_SOURCE_SNAPSHOT);
      return;
    }
    try {
      const microphones = await listMicrophones();
      let applications: DesktopAudioSourceSnapshot['applications'] = [];
      let systemAudioSupported = true;
      if (api?.audioSources?.listApplicationSources) {
        const listed = await api.audioSources.listApplicationSources();
        if (listed.ok) {
          applications = listed.sources;
          systemAudioSupported = listed.systemAudioSupported;
        }
      }
      setSnapshot((current) => ({
        ...current,
        microphones,
        applications,
        systemAudioSupported,
        applicationAudioSupported: false,
        applicationAudioNote: APPLICATION_AUDIO_UNSUPPORTED_NOTE,
        errorMessage: null,
        microphoneDeviceId:
          current.microphoneDeviceId &&
          microphones.some((device) => device.deviceId === current.microphoneDeviceId)
            ? current.microphoneDeviceId
            : null,
      }));
    } catch {
      setSnapshot((current) => ({
        ...current,
        errorMessage: 'Unable to enumerate audio devices.',
      }));
    }
  }, [api, authenticated]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setKind = useCallback((kind: AudioSourceKind) => {
    setSnapshot((current) => ({
      ...current,
      kind:
        kind === 'application' && !current.applicationAudioSupported
          ? current.kind
          : kind === 'system' && !current.systemAudioSupported
            ? current.kind
            : kind,
      errorMessage:
        kind === 'application' && !current.applicationAudioSupported
          ? APPLICATION_AUDIO_UNSUPPORTED_NOTE
          : null,
    }));
  }, []);

  const setMicrophoneDeviceId = useCallback((deviceId: string) => {
    setSnapshot((current) => ({
      ...current,
      microphoneDeviceId: deviceId || null,
    }));
  }, []);

  const setApplicationSourceId = useCallback((sourceId: string) => {
    setSnapshot((current) => ({
      ...current,
      applicationSourceId: sourceId || null,
    }));
  }, []);

  const sourceLabel = useMemo(() => {
    if (snapshot.kind === 'system') {
      return 'System audio';
    }
    if (snapshot.kind === 'application') {
      return 'Application audio (unavailable)';
    }
    const selected = snapshot.microphones.find(
      (device) => device.deviceId === snapshot.microphoneDeviceId,
    );
    return selected?.label ?? 'Default microphone';
  }, [snapshot]);

  return {
    snapshot,
    sourceLabel,
    refresh,
    setKind,
    setMicrophoneDeviceId,
    setApplicationSourceId,
  };
}
