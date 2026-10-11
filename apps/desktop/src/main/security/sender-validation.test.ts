import { describe, expect, it, vi } from 'vitest';

import { isTrustedIpcSender } from './sender-validation.js';

function createSender(overrides: {
  id?: number;
  destroyed?: boolean;
  url?: string;
  throwOnUrl?: boolean;
}) {
  return {
    id: overrides.id ?? 1,
    isDestroyed: () => overrides.destroyed ?? false,
    getURL: () => {
      if (overrides.throwOnUrl) {
        throw new Error('unavailable');
      }
      return overrides.url ?? 'http://localhost:5173/';
    },
  } as never;
}

describe('sender validation', () => {
  it('accepts the primary development renderer', () => {
    expect(
      isTrustedIpcSender(createSender({ id: 7, url: 'http://localhost:5173/' }), {
        isPackaged: false,
        primaryWebContentsId: 7,
        devServerOrigin: 'http://localhost:5173',
      }),
    ).toBe(true);
  });

  it('accepts packaged file URLs from the primary window', () => {
    expect(
      isTrustedIpcSender(createSender({ id: 3, url: 'file:///C:/app/dist/renderer/index.html' }), {
        isPackaged: true,
        primaryWebContentsId: 3,
      }),
    ).toBe(true);
  });

  it('accepts unpackaged built-renderer file URLs when allowFileRenderer is set', () => {
    expect(
      isTrustedIpcSender(createSender({ id: 3, url: 'file:///C:/app/dist/renderer/index.html' }), {
        isPackaged: false,
        primaryWebContentsId: 3,
        allowFileRenderer: true,
        devServerOrigin: 'http://localhost:5173',
      }),
    ).toBe(true);

    expect(
      isTrustedIpcSender(createSender({ id: 3, url: 'file:///C:/app/dist/renderer/index.html' }), {
        isPackaged: false,
        primaryWebContentsId: 3,
        allowFileRenderer: false,
        devServerOrigin: 'http://localhost:5173',
      }),
    ).toBe(false);
  });

  it('treats localhost and 127.0.0.1 as equivalent Vite origins', () => {
    expect(
      isTrustedIpcSender(createSender({ id: 7, url: 'http://127.0.0.1:5173/' }), {
        isPackaged: false,
        primaryWebContentsId: 7,
        devServerOrigin: 'http://localhost:5173',
      }),
    ).toBe(true);
  });

  it('rejects unexpected web contents and origins', () => {
    expect(
      isTrustedIpcSender(createSender({ id: 9 }), {
        isPackaged: false,
        primaryWebContentsId: 7,
        devServerOrigin: 'http://localhost:5173',
      }),
    ).toBe(false);

    expect(
      isTrustedIpcSender(createSender({ id: 7, url: 'https://evil.example' }), {
        isPackaged: false,
        primaryWebContentsId: 7,
        devServerOrigin: 'http://localhost:5173',
      }),
    ).toBe(false);

    expect(
      isTrustedIpcSender(createSender({ id: 7, destroyed: true }), {
        isPackaged: false,
        primaryWebContentsId: 7,
        devServerOrigin: 'http://localhost:5173',
      }),
    ).toBe(false);

    expect(
      isTrustedIpcSender(createSender({ id: 7, url: 'http://localhost:5173/' }), {
        isPackaged: true,
        primaryWebContentsId: 7,
      }),
    ).toBe(false);
  });

  it('rejects senders without a primary window', () => {
    expect(
      isTrustedIpcSender(createSender({ id: 1 }), {
        isPackaged: false,
        primaryWebContentsId: null,
      }),
    ).toBe(false);
  });

  it('rejects senders that cannot report a URL', () => {
    const warn = vi.fn();
    void warn;
    expect(
      isTrustedIpcSender(createSender({ id: 1, throwOnUrl: true }), {
        isPackaged: false,
        primaryWebContentsId: 1,
        devServerOrigin: 'http://localhost:5173',
      }),
    ).toBe(false);
  });
});
