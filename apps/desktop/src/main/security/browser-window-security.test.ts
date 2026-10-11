import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

describe('BrowserWindow security configuration', () => {
  it('keeps isolation defaults enabled in createMainWindow', () => {
    const sourcePath = path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      '../windows/create-main-window.ts',
    );
    const source = readFileSync(sourcePath, 'utf8');

    expect(source).toContain('contextIsolation: true');
    expect(source).toContain('nodeIntegration: false');
    expect(source).toContain('sandbox: true');
    expect(source).toContain('webSecurity: true');
    expect(source).toContain('Dev server unavailable; loading built renderer from disk');
    expect(source).toContain('loadFile(options.rendererFilePath)');
    expect(source).not.toContain('nodeIntegration: true');
    expect(source).not.toContain('contextIsolation: false');
  });

  it('applies default-deny permission handling', () => {
    const sourcePath = path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      'permission-policy.ts',
    );
    const source = readFileSync(sourcePath, 'utf8');
    expect(source).toContain('setPermissionRequestHandler');
    expect(source).toContain('callback(false)');
  });
});
