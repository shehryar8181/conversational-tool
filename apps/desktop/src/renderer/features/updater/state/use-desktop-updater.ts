import { useCallback, useEffect, useState } from 'react';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import type { DesktopUpdaterSnapshot } from '../../../../shared/types/updater-types.js';

const INITIAL: DesktopUpdaterSnapshot = {
  phase: 'disabled',
  currentVersion: '0.0.0',
  availableVersion: null,
  releaseNotes: null,
  progress: null,
  errorCode: null,
  errorMessage: null,
  canInstall: false,
  updatesConfigured: false,
  channel: 'stable',
};

export function useDesktopUpdater(api: DesktopAPI | null) {
  const [snapshot, setSnapshot] = useState<DesktopUpdaterSnapshot>(INITIAL);
  const [busy, setBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!api) {
      return;
    }
    let cancelled = false;
    void api.updater.getSnapshot().then((next) => {
      if (!cancelled) {
        setSnapshot(next);
      }
    });
    const unsubscribe = api.updater.onStateChanged((next) => {
      setSnapshot(next);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [api]);

  const check = useCallback(async () => {
    if (!api || busy) {
      return;
    }
    setBusy(true);
    setActionMessage(null);
    try {
      const result = await api.updater.check();
      setSnapshot(result.snapshot);
      if (!result.ok) {
        setActionMessage(result.message ?? 'Unable to check for updates.');
      }
    } finally {
      setBusy(false);
    }
  }, [api, busy]);

  const download = useCallback(async () => {
    if (!api || busy) {
      return;
    }
    setBusy(true);
    setActionMessage(null);
    try {
      const result = await api.updater.download();
      setSnapshot(result.snapshot);
      if (!result.ok) {
        setActionMessage(result.message ?? 'Unable to download the update.');
      }
    } finally {
      setBusy(false);
    }
  }, [api, busy]);

  const install = useCallback(async () => {
    if (!api || busy) {
      return;
    }
    setBusy(true);
    setActionMessage(null);
    try {
      const result = await api.updater.install();
      setSnapshot(result.snapshot);
      if (!result.ok) {
        setActionMessage(result.message ?? 'Unable to install the update.');
      }
    } finally {
      setBusy(false);
    }
  }, [api, busy]);

  return {
    snapshot,
    busy,
    actionMessage,
    check,
    download,
    install,
  };
}
