import { desktopCapturer } from 'electron';

import type { DesktopAudioApplicationSource } from '../../shared/types/audio-source-types.js';
import {
  setLoopbackCaptureAllowed,
  isLoopbackCaptureAllowed,
} from '../security/permission-policy.js';

export function createAudioSourceHandlers() {
  return {
    async listApplicationSources(): Promise<{
      ok: boolean;
      sources: readonly DesktopAudioApplicationSource[];
      systemAudioSupported: boolean;
      message?: string;
    }> {
      try {
        const sources = await desktopCapturer.getSources({
          types: ['window'],
          fetchWindowIcons: false,
        });
        return {
          ok: true,
          systemAudioSupported: process.platform === 'win32',
          // Window titles are listed for transparency, but isolated app audio is not claimed.
          sources: sources.slice(0, 40).map((source) => ({
            id: source.id,
            name: source.name,
          })),
        };
      } catch {
        return {
          ok: false,
          sources: [],
          systemAudioSupported: process.platform === 'win32',
          message: 'Unable to list application windows.',
        };
      }
    },

    async setLoopbackCaptureAllowed(allowed: boolean): Promise<{ ok: boolean; allowed: boolean }> {
      setLoopbackCaptureAllowed(Boolean(allowed));
      return { ok: true, allowed: isLoopbackCaptureAllowed() };
    },
  };
}

export type AudioSourceHandlers = ReturnType<typeof createAudioSourceHandlers>;
