import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

describe('desktop config', () => {
  it('requires packaged API and web origins and defaults auth origin safely', () => {
    const source = readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), 'desktop-config.ts'),
      'utf8',
    );

    expect(source).toContain('DESKTOP_API_URL');
    expect(source).toContain('DESKTOP_WEB_URL');
    expect(source).toContain('DESKTOP_AUTH_ORIGIN');
    expect(source).toContain('requireInPackaged: true');
    expect(source).toContain('http://localhost:5173');
    expect(source).toContain('must use https in packaged builds');
    expect(source).not.toContain('BETTER_AUTH_SECRET');
    expect(source).not.toContain('DATABASE_URL');
  });
});
