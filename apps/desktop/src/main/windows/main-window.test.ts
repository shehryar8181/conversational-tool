import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

describe('@project/desktop', () => {
  it('configures a secure BrowserWindow factory', () => {
    const sourcePath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'main-window.ts');
    const source = readFileSync(sourcePath, 'utf8');

    expect(source).toContain('contextIsolation: true');
    expect(source).toContain('nodeIntegration: false');
    expect(source).toContain('sandbox: true');
  });
});
