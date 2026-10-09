import { useEffect, useState } from 'react';

import type { RealtimeClientSnapshot } from '@project/realtime/browser';

import { getDesktopApi } from '../../../hooks/use-desktop-api.js';

const INITIAL: RealtimeClientSnapshot = {
  phase: 'idle',
  connectionId: null,
  protocolVersion: null,
  errorCode: null,
  errorMessage: null,
  lastReadyAt: null,
};

export function useDesktopRealtime() {
  const [snapshot, setSnapshot] = useState<RealtimeClientSnapshot>(INITIAL);

  useEffect(() => {
    const api = getDesktopApi();
    if (!api) {
      return;
    }

    let cancelled = false;
    const unsubscribe = api.realtime.onStateChanged((next) => {
      if (!cancelled) {
        setSnapshot(next);
      }
    });

    void api.realtime.getSnapshot().then((next) => {
      if (!cancelled) {
        setSnapshot(next);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return { snapshot };
}
