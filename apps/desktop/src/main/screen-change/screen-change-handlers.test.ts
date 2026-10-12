import { describe, expect, it, vi } from 'vitest';

import type { DesktopIpcContext } from '../ipc/register-ipc-handlers.js';
import { createScreenChangeHandlers } from './screen-change-handlers.js';
import { createSolidGrayscaleFrame } from './screen-change-diff.js';
import { createScreenChangeMonitor } from './screen-change-monitor.js';

function createContext(trusted = true): DesktopIpcContext {
  return {
    getPrimaryWindow: () => null,
    getSenderTrustContext: () => ({
      isPackaged: false,
      primaryWebContentsId: trusted ? 1 : 99,
      devServerOrigin: 'http://localhost:5173',
      rendererRootDir: 'C:\\app\\dist\\renderer',
    }),
    userDataPath: '/tmp',
    getConfig: () =>
      ({
        apiBaseUrl: 'http://localhost:3001',
        webBaseUrl: 'http://localhost:3000',
        authOrigin: 'http://localhost:3000',
      }) as never,
  } as DesktopIpcContext;
}

function createEvent(senderId = 1) {
  return {
    sender: {
      id: senderId,
      isDestroyed: () => false,
      getURL: () => 'http://localhost:5173/',
    },
  } as Electron.IpcMainInvokeEvent;
}

describe('screen change handlers', () => {
  it('rejects malformed start requests without starting monitoring', async () => {
    const monitor = createScreenChangeMonitor({
      getPrimaryWindow: () => null,
      sampleSource: vi.fn(async () => ({
        ok: true as const,
        frame: createSolidGrayscaleFrame(4, 4, 10),
        sourceId: 'screen:0:0',
        sourceKind: 'screen' as const,
        sourceLabel: 'Display',
      })),
    });
    const handlers = createScreenChangeHandlers(createContext(), { monitor });

    const result = await handlers.start(createEvent(), { sourceId: 'not-a-source' });
    expect(result.ok).toBe(false);
    expect(result.code).toBe('invalid_selection');
    expect(result.snapshot.monitoring).toBe(false);
    expect(JSON.stringify(result)).not.toMatch(/pngBytes|base64|pixels/);
  });

  it('rejects untrusted senders', async () => {
    const handlers = createScreenChangeHandlers(createContext(false));
    const result = await handlers.start(createEvent(1), { sourceId: 'screen:0:0' });
    expect(result.ok).toBe(false);
    expect(result.snapshot.monitoring).toBe(false);
  });

  it('starts and stops monitoring for a trusted sender', async () => {
    const monitor = createScreenChangeMonitor({
      getPrimaryWindow: () => null,
      sampleSource: vi.fn(async () => ({
        ok: true as const,
        frame: createSolidGrayscaleFrame(4, 4, 10),
        sourceId: 'screen:0:0',
        sourceKind: 'screen' as const,
        sourceLabel: 'Display',
      })),
      intervalMs: 60_000,
      confirmSamples: 1,
    });
    const handlers = createScreenChangeHandlers(createContext(), { monitor });

    const started = await handlers.start(createEvent(), { sourceId: 'screen:0:0' });
    expect(started.ok).toBe(true);
    expect(started.snapshot.phase).toBe('monitoring');
    expect(started.snapshot.lastChange).toBeNull();

    const stopped = await handlers.stop(createEvent());
    expect(stopped.ok).toBe(true);
    expect(stopped.snapshot.monitoring).toBe(false);

    const snapshot = await handlers.getSnapshot(createEvent());
    expect(snapshot.snapshot.monitoring).toBe(false);
  });
});
