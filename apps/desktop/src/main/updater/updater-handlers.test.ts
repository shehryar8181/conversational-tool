import { describe, expect, it, vi } from 'vitest';

import type { DesktopUpdaterSnapshot } from '../../shared/types/updater-types.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { createDesktopUpdaterService } from './desktop-updater-service.js';
import { createMockUpdaterEngine } from './mock-updater-engine.js';
import type { DesktopUpdaterConfig } from './updater-config.js';
import { createUpdaterHandlers } from './updater-handlers.js';

const disabledSnapshot: DesktopUpdaterSnapshot = {
  phase: 'disabled',
  currentVersion: '0.0.0',
  availableVersion: null,
  releaseNotes: null,
  progress: null,
  errorCode: 'UPDATES_DISABLED',
  errorMessage: 'Updates are disabled.',
  canInstall: false,
  updatesConfigured: false,
  channel: 'stable',
};

function createEvent(trusted: boolean) {
  return {
    sender: {
      id: trusted ? 1 : 2,
      isDestroyed: () => false,
      getURL: () => (trusted ? 'http://localhost:5173/' : 'https://evil.example/'),
    },
  } as never;
}

describe('updater handlers (M48)', () => {
  const config: DesktopUpdaterConfig = {
    enabled: true,
    allowMock: true,
    feedUrl: null,
    channel: 'stable',
    codeSigningConfigured: false,
    isPackaged: false,
  };

  it('rejects untrusted senders', () => {
    const service = createDesktopUpdaterService({
      config,
      currentVersion: '1.0.0',
      createEngine: createMockUpdaterEngine(),
    });
    const handlers = createUpdaterHandlers({
      getUpdater: () => service,
      getSenderTrustContext: () => ({
        isPackaged: false,
        primaryWebContentsId: 1,
        devServerOrigin: 'http://localhost:5173',
        rendererRootDir: 'C:\\app\\dist\\renderer',
      }),
    });

    expect(() => handlers.getSnapshot(createEvent(false))).toThrow(IpcValidationError);
    service.dispose();
  });

  it('returns snapshot for trusted senders', () => {
    const service = createDesktopUpdaterService({
      config: { ...config, enabled: false },
      currentVersion: '1.0.0',
      createEngine: createMockUpdaterEngine(),
    });
    const handlers = createUpdaterHandlers({
      getUpdater: () => service,
      getSenderTrustContext: () => ({
        isPackaged: false,
        primaryWebContentsId: 1,
        devServerOrigin: 'http://localhost:5173',
        rendererRootDir: 'C:\\app\\dist\\renderer',
      }),
    });

    const snapshot = handlers.getSnapshot(createEvent(true));
    expect(snapshot.phase).toBe('disabled');
    expect(snapshot.currentVersion).toBe('1.0.0');
    service.dispose();
  });

  it('does not accept feed URLs from renderer (no IPC parameter)', async () => {
    const checkForUpdates = vi.fn(async () => ({
      ok: true as const,
      snapshot: disabledSnapshot,
    }));
    const service = {
      getSnapshot: () => disabledSnapshot,
      checkForUpdates,
      downloadUpdate: vi.fn(),
      installUpdate: vi.fn(),
      dispose: vi.fn(),
    };
    const handlers = createUpdaterHandlers({
      getUpdater: () => service as never,
      getSenderTrustContext: () => ({
        isPackaged: false,
        primaryWebContentsId: 1,
        devServerOrigin: 'http://localhost:5173',
        rendererRootDir: 'C:\\app\\dist\\renderer',
      }),
    });

    await handlers.check(createEvent(true));
    expect(checkForUpdates).toHaveBeenCalledTimes(1);
    expect(checkForUpdates.mock.calls[0]).toEqual([]);
  });
});
