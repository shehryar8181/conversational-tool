import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const stylesPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'globals.css');

describe('shared globals.css', () => {
  it('defines light and dark semantic tokens', () => {
    const css = readFileSync(stylesPath, 'utf8');
    expect(css).toMatch(/@import ['"]tailwindcss['"]/);
    expect(css).toContain('--background:');
    expect(css).toContain('--foreground:');
    expect(css).toContain('--primary:');
    expect(css).toContain('--destructive:');
    expect(css).toContain('--success:');
    expect(css).toContain('--warning:');
    expect(css).toContain('--info:');
    expect(css).toContain('.dark');
    expect(css).toContain('prefers-reduced-motion');
    expect(css).toContain('@source');
  });
});
