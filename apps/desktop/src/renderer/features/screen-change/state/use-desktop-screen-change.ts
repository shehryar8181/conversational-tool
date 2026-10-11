import { useCallback, useEffect, useRef, useState } from 'react';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import type { DesktopScreenChangeSnapshot } from '../../../../shared/types/screen-change-types.js';
import { INITIAL_SCREEN_CHANGE_SNAPSHOT } from '../../../../shared/types/screen-change-types.js';

export interface UseDesktopScreenChangeOptions {
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
  /** Current M25 source id eligible for monitoring (selected or captured). */
  readonly selectedSourceId: string | null;
}

export function useDesktopScreenChange({
  api,
  authenticated,
  selectedSourceId,
}: UseDesktopScreenChangeOptions) {
  const [snapshot, setSnapshot] = useState<DesktopScreenChangeSnapshot>(
    INITIAL_SCREEN_CHANGE_SNAPSHOT,
  );
  const disposedRef = useRef(false);
  const snapshotRef = useRef(snapshot);
  const monitoredSourceRef = useRef<string | null>(null);

  useEffect(() => {
    snapshotRef.current = snapshot;
    monitoredSourceRef.current = snapshot.monitoring ? snapshot.sourceId : null;
  }, [snapshot]);

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
    };
  }, []);

  const stopMonitoring = useCallback(async () => {
    if (!api?.screenChange) {
      setSnapshot({ ...INITIAL_SCREEN_CHANGE_SNAPSHOT });
      return;
    }
    try {
      const result = await api.screenChange.stop();
      if (!disposedRef.current) {
        setSnapshot(result.snapshot);
      }
    } catch {
      if (!disposedRef.current) {
        setSnapshot({ ...INITIAL_SCREEN_CHANGE_SNAPSHOT });
      }
    }
  }, [api]);

  useEffect(() => {
    if (!api?.screenChange || !authenticated) {
      void stopMonitoring();
      return;
    }

    let cancelled = false;

    void api.screenChange.getSnapshot().then((result) => {
      if (!cancelled && !disposedRef.current && result.ok) {
        setSnapshot(result.snapshot);
      }
    });

    const unsubscribe = api.screenChange.onStateChanged((next) => {
      if (!cancelled && !disposedRef.current) {
        setSnapshot(next);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [api, authenticated, stopMonitoring]);

  // Stop when the M25 source is cleared or switched away from the monitored source.
  useEffect(() => {
    const monitored = monitoredSourceRef.current;
    if (!monitored) {
      return;
    }
    if (selectedSourceId !== monitored) {
      void stopMonitoring();
    }
  }, [selectedSourceId, stopMonitoring]);

  const startMonitoring = useCallback(async () => {
    if (!api?.screenChange || !authenticated || !selectedSourceId) {
      return;
    }
    setSnapshot((prev) => ({
      ...prev,
      phase: 'starting',
      errorMessage: null,
      errorCode: null,
    }));
    try {
      const result = await api.screenChange.start({ sourceId: selectedSourceId });
      if (!disposedRef.current) {
        setSnapshot(result.snapshot);
      }
    } catch {
      if (!disposedRef.current) {
        setSnapshot({
          ...INITIAL_SCREEN_CHANGE_SNAPSHOT,
          phase: 'capture_failed',
          errorMessage: 'Unable to start screen monitoring. Try again.',
          errorCode: 'capture_failed',
        });
      }
    }
  }, [api, authenticated, selectedSourceId]);

  return {
    snapshot,
    startMonitoring,
    stopMonitoring,
    canStart: Boolean(authenticated && selectedSourceId && !snapshot.monitoring),
  };
}
