import { describe, expect, it } from 'vitest';

import {
  canContactRemoteFeed,
  canInstallUnderTrustPolicy,
  loadDesktopUpdaterConfig,
} from './updater-config.js';

describe('desktop updater config (M48)', () => {
  it('defaults to disabled without inventing a feed', () => {
    const config = loadDesktopUpdaterConfig({
      isPackaged: false,
      env: {},
    });
    expect(config.enabled).toBe(false);
    expect(config.feedUrl).toBeNull();
    expect(canContactRemoteFeed(config)).toBe(false);
  });

  it('rejects non-https feeds for packaged builds', () => {
    expect(() =>
      loadDesktopUpdaterConfig({
        isPackaged: true,
        env: {
          DESKTOP_UPDATES_ENABLED: 'true',
          DESKTOP_UPDATE_FEED_URL: 'http://evil.example/updates',
        },
      }),
    ).toThrow(/https/i);
  });

  it('requires signing readiness before packaged installs', () => {
    const config = loadDesktopUpdaterConfig({
      isPackaged: true,
      env: {
        DESKTOP_UPDATES_ENABLED: 'true',
        DESKTOP_UPDATE_FEED_URL: 'https://updates.example/desktop',
        DESKTOP_CODE_SIGNING_CONFIGURED: 'false',
      },
    });
    expect(canContactRemoteFeed(config)).toBe(true);
    expect(canInstallUnderTrustPolicy(config)).toBe(false);
  });

  it('does not allow mock mode in packaged builds', () => {
    const config = loadDesktopUpdaterConfig({
      isPackaged: true,
      env: {
        DESKTOP_UPDATE_ALLOW_MOCK: 'true',
        DESKTOP_UPDATES_ENABLED: 'true',
        DESKTOP_UPDATE_FEED_URL: 'https://updates.example/desktop',
      },
    });
    expect(config.allowMock).toBe(false);
  });
});
