import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

describe('desktop dependency boundaries', () => {
  it('does not depend on server-only workspace packages', () => {
    const packageJsonPath = path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      '../../package.json',
    );
    const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };

    const deps = {
      ...packageJson.dependencies,
      ...packageJson.devDependencies,
    };

    expect(deps['@project/db']).toBeUndefined();
    expect(deps['@project/redis']).toBeUndefined();
    expect(deps['@project/queue']).toBeUndefined();
    expect(deps['@project/auth']).toBeUndefined();
    expect(deps['@project/ui']).toBeTruthy();
    expect(deps['@project/telemetry']).toBeTruthy();
  });
});
