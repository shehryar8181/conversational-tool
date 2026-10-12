import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { describeSenderTrust, isTrustedIpcSender } from './sender-validation.js';

const rendererRoot = path.join('C:', 'app', 'dist', 'renderer');
const rendererIndex = pathToFileURL(path.join(rendererRoot, 'index.html')).href;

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
        rendererRootDir: rendererRoot,
      }),
    ).toBe(true);
  });

  it('accepts packaged file URLs only under the renderer root', () => {
    expect(
      isTrustedIpcSender(createSender({ id: 3, url: rendererIndex }), {
        isPackaged: true,
        primaryWebContentsId: 3,
        rendererRootDir: rendererRoot,
      }),
    ).toBe(true);

    expect(
      isTrustedIpcSender(
        createSender({ id: 3, url: pathToFileURL(path.join('C:', 'Temp', 'evil.html')).href }),
        {
          isPackaged: true,
          primaryWebContentsId: 3,
          rendererRootDir: rendererRoot,
        },
      ),
    ).toBe(false);
  });

  it('accepts unpackaged built-renderer file URLs (electron . / pnpm start)', () => {
    expect(
      isTrustedIpcSender(createSender({ id: 3, url: rendererIndex }), {
        isPackaged: false,
        primaryWebContentsId: 3,
        devServerOrigin: 'http://localhost:5173',
        rendererRootDir: rendererRoot,
      }),
    ).toBe(true);
  });

  it('treats localhost and 127.0.0.1 as equivalent Vite origins', () => {
    expect(
      isTrustedIpcSender(createSender({ id: 7, url: 'http://127.0.0.1:5173/' }), {
        isPackaged: false,
        primaryWebContentsId: 7,
        devServerOrigin: 'http://localhost:5173',
        rendererRootDir: rendererRoot,
      }),
    ).toBe(true);
  });

  it('rejects unexpected web contents and origins', () => {
    expect(
      isTrustedIpcSender(createSender({ id: 9 }), {
        isPackaged: false,
        primaryWebContentsId: 7,
        devServerOrigin: 'http://localhost:5173',
        rendererRootDir: rendererRoot,
      }),
    ).toBe(false);

    expect(
      isTrustedIpcSender(createSender({ id: 7, url: 'https://evil.example' }), {
        isPackaged: false,
        primaryWebContentsId: 7,
        devServerOrigin: 'http://localhost:5173',
        rendererRootDir: rendererRoot,
      }),
    ).toBe(false);

    expect(
      isTrustedIpcSender(createSender({ id: 7, destroyed: true }), {
        isPackaged: false,
        primaryWebContentsId: 7,
        devServerOrigin: 'http://localhost:5173',
        rendererRootDir: rendererRoot,
      }),
    ).toBe(false);

    expect(
      isTrustedIpcSender(createSender({ id: 7, url: 'http://localhost:5173/' }), {
        isPackaged: true,
        primaryWebContentsId: 7,
        rendererRootDir: rendererRoot,
      }),
    ).toBe(false);
  });

  it('rejects senders without a primary window', () => {
    expect(
      isTrustedIpcSender(createSender({ id: 1 }), {
        isPackaged: false,
        primaryWebContentsId: null,
        rendererRootDir: rendererRoot,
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
        rendererRootDir: rendererRoot,
      }),
    ).toBe(false);
  });

  it('describes trust decisions without exposing full file paths', () => {
    const description = describeSenderTrust(createSender({ id: 3, url: rendererIndex }), {
      isPackaged: false,
      primaryWebContentsId: 3,
      rendererRootDir: rendererRoot,
    });
    expect(description.trusted).toBe(true);
    expect(description.urlScheme).toBe('file');
    expect(description.urlOrigin).toBe('file:');
    expect(JSON.stringify(description)).not.toContain('renderer');
  });
});
