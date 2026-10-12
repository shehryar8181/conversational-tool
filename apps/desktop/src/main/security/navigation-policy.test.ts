import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';

import { isAllowedNavigation } from './navigation-policy.js';
import { buildContentSecurityPolicy } from './content-security-policy.js';

describe('navigation and CSP policy', () => {
  const rendererRoot = path.join('C:', 'app', 'dist', 'renderer');

  it('allows only configured renderer origins and renderer-root file URLs', () => {
    expect(
      isAllowedNavigation('http://localhost:5173/', {
        allowedHttpOrigins: ['http://localhost:5173'],
        rendererRootDir: rendererRoot,
      }),
    ).toBe(true);
    expect(
      isAllowedNavigation(pathToFileURL(path.join(rendererRoot, 'index.html')).href, {
        allowedHttpOrigins: [],
        rendererRootDir: rendererRoot,
      }),
    ).toBe(true);
    expect(
      isAllowedNavigation(pathToFileURL(path.join('C:', 'Temp', 'evil.html')).href, {
        allowedHttpOrigins: ['file:'],
        rendererRootDir: rendererRoot,
      }),
    ).toBe(false);
    expect(
      isAllowedNavigation('https://example.com', {
        allowedHttpOrigins: ['http://localhost:5173'],
        rendererRootDir: rendererRoot,
      }),
    ).toBe(false);
    expect(
      isAllowedNavigation('javascript:alert(1)', {
        allowedHttpOrigins: ['http://localhost:5173'],
        rendererRootDir: rendererRoot,
      }),
    ).toBe(false);
  });

  it('builds stricter packaged CSP than development CSP', () => {
    const packaged = buildContentSecurityPolicy({ isPackaged: true });
    const development = buildContentSecurityPolicy({
      isPackaged: false,
      rendererDevUrl: 'http://localhost:5173',
    });

    expect(packaged).toContain("script-src 'self'");
    expect(packaged).toContain("worker-src 'self' blob:");
    expect(packaged).toContain("img-src 'self' data: blob:");
    expect(packaged).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(packaged).not.toContain('localhost:5173');
    expect(development).toContain("script-src 'self' 'unsafe-inline' http://localhost:5173");
    expect(development).toContain("worker-src 'self' blob: http://localhost:5173");
    expect(development).toContain('http://localhost:5173');
    expect(development).toContain('ws://localhost:5173');
  });
});
