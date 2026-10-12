import { describe, expect, it, vi } from 'vitest';

import { createDesktopUpdaterService } from './desktop-updater-service.js';
import { createMockUpdaterEngine } from './mock-updater-engine.js';
import type { DesktopUpdaterConfig } from './updater-config.js';

function baseConfig(overrides?: Partial<DesktopUpdaterConfig>): DesktopUpdaterConfig {
  return {
    enabled: true,
    feedUrl: 'https://updates.example/desktop',
    channel: 'stable',
    codeSigningConfigured: true,
    allowMock: true,
    isPackaged: false,
    ...overrides,
  };
}

describe('DesktopUpdaterService (M48)', () => {
  it('stays disabled when updates are not enabled', () => {
    const service = createDesktopUpdaterService({
      config: baseConfig({ enabled: false, feedUrl: null }),
      currentVersion: '0.0.0',
      createEngine: createMockUpdaterEngine({ availableVersion: '0.0.1' }),
    });
    expect(service.getSnapshot().phase).toBe('disabled');
    expect(service.getSnapshot().updatesConfigured).toBe(false);
  });

  it('reports available update and downloads without claiming install when unsigned policy blocks', async () => {
    const service = createDesktopUpdaterService({
      config: baseConfig({
        isPackaged: true,
        allowMock: false,
        codeSigningConfigured: false,
        enabled: true,
        feedUrl: 'https://updates.example/desktop',
      }),
      currentVersion: '0.0.0',
      // Packaged + no allowMock would use electron engine; force mock via allowMock false
      // but canContactRemoteFeed is true. createEngine still injected.
      createEngine: createMockUpdaterEngine({
        availableVersion: '1.2.3',
        releaseNotes: '<b>Notes</b>',
      }),
    });

    // With isPackaged true and allowMock false, canContactRemoteFeed is still true
    // because feed is set and enabled.
    const check = await service.checkForUpdates();
    expect(check.ok).toBe(true);
    expect(check.snapshot.phase).toBe('available');
    expect(check.snapshot.availableVersion).toBe('1.2.3');
    expect(check.snapshot.releaseNotes).toBe('Notes');

    const downloaded = await service.downloadUpdate();
    expect(downloaded.snapshot.phase).toBe('error');
    expect(downloaded.snapshot.errorCode).toBe('SIGNATURE_REQUIRED');
    expect(downloaded.snapshot.canInstall).toBe(false);
  });

  it('installs only when ready and critical work is inactive', async () => {
    const critical = vi.fn(() => false);
    const service = createDesktopUpdaterService({
      config: baseConfig({ codeSigningConfigured: true, allowMock: true }),
      currentVersion: '0.0.0',
      createEngine: createMockUpdaterEngine({ availableVersion: '0.1.0' }),
      isCriticalWorkActive: critical,
    });

    await service.checkForUpdates();
    await service.downloadUpdate();
    expect(service.getSnapshot().phase).toBe('ready');
    expect(service.installUpdate().ok).toBe(true);

    critical.mockReturnValue(true);
    // After install mock leaves phase ready; re-download path
    const blocked = createDesktopUpdaterService({
      config: baseConfig({ codeSigningConfigured: true, allowMock: true }),
      currentVersion: '0.0.0',
      createEngine: createMockUpdaterEngine({ availableVersion: '0.1.1' }),
      isCriticalWorkActive: () => true,
    });
    await blocked.checkForUpdates();
    await blocked.downloadUpdate();
    expect(blocked.installUpdate().ok).toBe(false);
    expect(blocked.installUpdate().message).toMatch(/Stop listening/i);
  });

  it('prevents overlapping checks', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const createEngine = createMockUpdaterEngine({ availableVersion: null });
    const service = createDesktopUpdaterService({
      config: baseConfig(),
      currentVersion: '0.0.0',
      createEngine: (handlers) => {
        const engine = createEngine(handlers);
        return {
          ...engine,
          async checkForUpdates() {
            handlers.onChecking();
            await gate;
            handlers.onUpdateNotAvailable();
          },
        };
      },
    });
    const first = service.checkForUpdates();
    const second = await service.checkForUpdates();
    expect(second.ok).toBe(false);
    expect(second.message).toMatch(/already in progress/i);
    release();
    await first;
  });
});
