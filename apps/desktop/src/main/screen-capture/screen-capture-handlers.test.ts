import { describe, expect, it, vi } from 'vitest';

import type { DesktopIpcContext } from '../ipc/register-ipc-handlers.js';
import { createScreenCaptureHandlers } from './screen-capture-handlers.js';
import { SCREEN_CAPTURE_MAX_PNG_BYTES } from './screen-capture-limits.js';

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

function createNativeImage(options: {
  empty?: boolean;
  width?: number;
  height?: number;
  png?: Buffer;
  dataUrl?: string;
}) {
  return {
    isEmpty: () => Boolean(options.empty),
    getSize: () => ({ width: options.width ?? 100, height: options.height ?? 50 }),
    toPNG: () => options.png ?? Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    toDataURL: () => options.dataUrl ?? 'data:image/png;base64,aaaa',
  };
}

function createSource(partial: {
  id: string;
  name: string;
  empty?: boolean;
  width?: number;
  height?: number;
  png?: Buffer;
  dataUrl?: string;
}) {
  return {
    id: partial.id,
    name: partial.name,
    display_id: '',
    appIcon: createNativeImage({ empty: true }),
    thumbnail: createNativeImage(partial),
  } as unknown as Electron.DesktopCapturerSource;
}

function createGetSources(all: Electron.DesktopCapturerSource[]) {
  return vi.fn(async (options: Electron.SourcesOptions) => {
    const types = options.types ?? [];
    return all.filter((source) => types.some((type) => source.id.startsWith(`${type}:`)));
  });
}

describe('screen capture handlers', () => {
  it('lists sanitized screen and window sources without requiring thumbnails', async () => {
    const getSources = createGetSources([
      createSource({ id: 'screen:0:0', name: 'Display 1', empty: true }),
      createSource({ id: 'window:12:0', name: 'Editor\u0001Private', empty: true }),
      createSource({ id: 'weird', name: 'Ignored', empty: true }),
    ]);
    const handlers = createScreenCaptureHandlers(createContext(), { getSources });

    const result = await handlers.listSources(createEvent());
    expect(result.ok).toBe(true);
    expect(result.sources).toHaveLength(2);
    expect(result.sources[0]).toEqual({
      id: 'screen:0:0',
      kind: 'screen',
      label: 'Display 1',
      thumbnailDataUrl: null,
    });
    expect(result.sources[1]?.label).toBe('Editor Private');
    expect(getSources).toHaveBeenCalledWith(
      expect.objectContaining({
        types: ['screen'],
        thumbnailSize: { width: 0, height: 0 },
      }),
    );
    expect(getSources).toHaveBeenCalledWith(
      expect.objectContaining({
        types: ['window'],
        thumbnailSize: { width: 0, height: 0 },
      }),
    );
  });

  it('returns screens when window enumeration times out', async () => {
    const getSources = vi.fn(async (options: Electron.SourcesOptions) => {
      if (options.types?.includes('window')) {
        return await new Promise<Electron.DesktopCapturerSource[]>(() => {
          // hang until timeout
        });
      }
      return [createSource({ id: 'screen:0:0', name: 'Display 1', empty: true })];
    });
    const handlers = createScreenCaptureHandlers(createContext(), { getSources });

    vi.useFakeTimers();
    const pending = handlers.listSources(createEvent());
    await vi.advanceTimersByTimeAsync(8_000);
    const result = await pending;
    vi.useRealTimers();

    expect(result.ok).toBe(true);
    expect(result.sources).toEqual([
      {
        id: 'screen:0:0',
        kind: 'screen',
        label: 'Display 1',
        thumbnailDataUrl: null,
      },
    ]);
  });

  it('returns a timeout error when every enumeration attempt stalls', async () => {
    const getSources = vi.fn(
      async () =>
        await new Promise<Electron.DesktopCapturerSource[]>(() => {
          // hang
        }),
    );
    const handlers = createScreenCaptureHandlers(createContext(), { getSources });

    vi.useFakeTimers();
    const pending = handlers.listSources(createEvent());
    await vi.advanceTimersByTimeAsync(8_000);
    const result = await pending;
    vi.useRealTimers();

    expect(result.ok).toBe(false);
    expect(result.code).toBe('timeout');
    expect(result.message).toMatch(/too long/i);
  });

  it('returns a sanitized error when enumeration fails', async () => {
    const getSources = vi.fn(async () => {
      throw new Error('permission denied by system');
    });
    const handlers = createScreenCaptureHandlers(createContext(), { getSources });
    const result = await handlers.listSources(createEvent());
    expect(result.ok).toBe(false);
    expect(result.code).toBe('permission_denied');
    expect(result.message).toMatch(/permission/i);
  });

  it('handles an empty source list', async () => {
    const handlers = createScreenCaptureHandlers(createContext(), {
      getSources: vi.fn(async () => []),
    });
    const result = await handlers.listSources(createEvent());
    expect(result.ok).toBe(false);
    expect(result.code).toBe('no_sources');
  });

  it('rejects untrusted senders without throwing through IPC', async () => {
    const handlers = createScreenCaptureHandlers(createContext(true), {
      getSources: vi.fn(async () => []),
    });
    const result = await handlers.listSources(createEvent(2));
    expect(result.ok).toBe(false);
    expect(result.code).toBe('enumeration_failed');
    expect(result.message).toMatch(/quit and restart the desktop app/i);
  });

  it('rejects malformed capture selections', async () => {
    const handlers = createScreenCaptureHandlers(createContext(), {
      getSources: vi.fn(async () => []),
    });
    const result = await handlers.captureSource(createEvent(), { sourceId: '../etc/passwd' });
    expect(result.ok).toBe(false);
    expect(result.code).toBe('invalid_selection');
  });

  it('captures an explicit source and returns PNG metadata without inventing another source', async () => {
    const png = Buffer.alloc(64, 7);
    const getSources = createGetSources([
      createSource({
        id: 'window:9:0',
        name: 'Terminal',
        width: 640,
        height: 360,
        png,
      }),
      createSource({ id: 'window:10:0', name: 'Other', width: 100, height: 100 }),
    ]);
    const handlers = createScreenCaptureHandlers(createContext(), {
      getSources,
      now: () => new Date('2026-10-11T12:00:00.000Z'),
    });

    const result = await handlers.captureSource(createEvent(), { sourceId: 'window:9:0' });
    expect(result.ok).toBe(true);
    expect(result.image?.sourceId).toBe('window:9:0');
    expect(result.image?.sourceKind).toBe('window');
    expect(result.image?.width).toBe(640);
    expect(result.image?.height).toBe(360);
    expect(result.image?.byteLength).toBe(64);
    expect(result.image?.pngBytes).toBeInstanceOf(Uint8Array);
    expect(getSources).toHaveBeenCalledWith(expect.objectContaining({ types: ['window'] }));
  });

  it('does not silently switch when the selected source disappears', async () => {
    const handlers = createScreenCaptureHandlers(createContext(), {
      getSources: createGetSources([
        createSource({ id: 'window:10:0', name: 'Other', width: 100, height: 100 }),
      ]),
    });
    const result = await handlers.captureSource(createEvent(), { sourceId: 'window:9:0' });
    expect(result.ok).toBe(false);
    expect(result.code).toBe('source_unavailable');
  });

  it('rejects oversized PNG payloads', async () => {
    const handlers = createScreenCaptureHandlers(createContext(), {
      getSources: createGetSources([
        createSource({
          id: 'screen:0:0',
          name: 'Huge',
          width: 100,
          height: 100,
          png: Buffer.alloc(SCREEN_CAPTURE_MAX_PNG_BYTES + 1, 1),
        }),
      ]),
    });
    const result = await handlers.captureSource(createEvent(), { sourceId: 'screen:0:0' });
    expect(result.ok).toBe(false);
    expect(result.code).toBe('image_too_large');
  });

  it('serializes concurrent captures as busy', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const getSources = vi.fn(async () => {
      await gate;
      return [
        createSource({
          id: 'screen:0:0',
          name: 'Display',
          width: 100,
          height: 100,
        }),
      ];
    });
    const handlers = createScreenCaptureHandlers(createContext(), { getSources });
    const first = handlers.captureSource(createEvent(), { sourceId: 'screen:0:0' });
    const second = await handlers.captureSource(createEvent(), { sourceId: 'screen:0:0' });
    expect(second.ok).toBe(false);
    expect(second.code).toBe('busy');
    release();
    const firstResult = await first;
    expect(firstResult.ok).toBe(true);
  });
});
