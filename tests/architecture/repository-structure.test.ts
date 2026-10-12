import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const requiredApps = ['desktop', 'web', 'admin', 'api', 'worker'];
const requiredPackages = [
  'ui',
  'types',
  'validation',
  'db',
  'redis',
  'queue',
  'auth',
  'ai',
  'realtime',
  'billing',
  'feature-flags',
  'prompts',
  'notifications',
  'config',
  'telemetry',
];

const requiredRootFiles = [
  'package.json',
  'pnpm-workspace.yaml',
  'turbo.json',
  'tsconfig.json',
  'tsconfig.base.json',
  'eslint.config.js',
  '.prettierrc',
  '.prettierignore',
  '.editorconfig',
  '.gitignore',
  '.nvmrc',
  'README.md',
  'LICENSE',
  'pnpm-lock.yaml',
  'docker-compose.yml',
];

describe('repository structure', () => {
  it('has all required apps', () => {
    for (const app of requiredApps) {
      expect(existsSync(path.join(repoRoot, 'apps', app, 'package.json'))).toBe(true);
    }
  });

  it('has all required packages', () => {
    for (const pkg of requiredPackages) {
      expect(existsSync(path.join(repoRoot, 'packages', pkg, 'package.json'))).toBe(true);
    }
  });

  it('has required root configuration files', () => {
    for (const file of requiredRootFiles) {
      expect(existsSync(path.join(repoRoot, file))).toBe(true);
    }
  });

  it('does not include forbidden alternate lockfiles', () => {
    expect(existsSync(path.join(repoRoot, 'package-lock.json'))).toBe(false);
    expect(existsSync(path.join(repoRoot, 'yarn.lock'))).toBe(false);
  });

  it('defines local Docker infrastructure boundaries', () => {
    const compose = readFileSync(path.join(repoRoot, 'docker-compose.yml'), 'utf8');
    expect(compose).toContain('postgres:16.10-alpine');
    expect(compose).toContain('redis:7.4.2-alpine');
    expect(compose).toContain('saas-local');
    expect(compose).toContain('postgres-data');
    expect(compose).toContain('redis-data');
    expect(compose).not.toContain('postgres:latest');
    expect(compose).not.toContain('redis:latest');
    expect(existsSync(path.join(repoRoot, 'infrastructure/docker/scripts/infra.mjs'))).toBe(true);
    expect(
      existsSync(path.join(repoRoot, 'docs/decisions/0002-docker-local-infrastructure.md')),
    ).toBe(true);
  });

  it('defines Drizzle database foundation boundaries', () => {
    expect(existsSync(path.join(repoRoot, 'packages/db/drizzle.config.ts'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'packages/db/src/schema/users.ts'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'packages/db/src/schema/workspaces.ts'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'packages/db/src/schema/workspace-members.ts'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'packages/db/drizzle/migrations'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/architecture/database.md'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/decisions/0003-database-id-strategy.md'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'docs/decisions/0004-database-enum-strategy.md'))).toBe(
      true,
    );
    expect(
      existsSync(path.join(repoRoot, 'docs/decisions/0005-database-migration-strategy.md')),
    ).toBe(true);

    const rootPackageJson = JSON.parse(
      readFileSync(path.join(repoRoot, 'package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> };
    expect(rootPackageJson.scripts?.['db:migrate']).toBeTruthy();
    expect(rootPackageJson.scripts?.['db:generate']).toBeTruthy();
  });

  it('defines API HTTP foundation boundaries', () => {
    expect(existsSync(path.join(repoRoot, 'docs/architecture/api-architecture.md'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/development/api-development.md'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/decisions/0007-api-architecture.md'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'apps/api/src/bootstrap/build-app.ts'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'apps/api/src/routes/v1/index.ts'))).toBe(true);

    const rootPackageJson = JSON.parse(
      readFileSync(path.join(repoRoot, 'package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> };
    expect(rootPackageJson.scripts?.['api:test']).toBeTruthy();

    const apiPackageJson = JSON.parse(
      readFileSync(path.join(repoRoot, 'apps/api/package.json'), 'utf8'),
    ) as { dependencies?: Record<string, string> };
    expect(apiPackageJson.dependencies?.fastify).toBeTruthy();
    expect(apiPackageJson.dependencies?.['@fastify/cors']).toBeTruthy();
    expect(apiPackageJson.dependencies?.['@fastify/swagger']).toBeTruthy();
  });

  it('defines Redis and queue infrastructure boundaries', () => {
    expect(existsSync(path.join(repoRoot, 'packages/redis/package.json'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'packages/queue/package.json'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/architecture/redis-and-queues.md'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/development/redis-development.md'))).toBe(true);
    expect(
      existsSync(path.join(repoRoot, 'docs/decisions/0006-redis-and-queue-architecture.md')),
    ).toBe(true);

    const rootPackageJson = JSON.parse(
      readFileSync(path.join(repoRoot, 'package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> };
    expect(rootPackageJson.scripts?.['redis:health']).toBeTruthy();
    expect(rootPackageJson.scripts?.['queue:test']).toBeTruthy();
    expect(rootPackageJson.scripts?.['worker:dev']).toBeTruthy();
  });

  it('defines authentication foundation boundaries', () => {
    expect(existsSync(path.join(repoRoot, 'packages/auth/src/server/create-auth.ts'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'packages/db/src/schema/auth-sessions.ts'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/architecture/authentication.md'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/development/authentication-development.md'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'docs/decisions/0008-authentication-framework.md'))).toBe(
      true,
    );

    const authPackageJson = JSON.parse(
      readFileSync(path.join(repoRoot, 'packages/auth/package.json'), 'utf8'),
    ) as { dependencies?: Record<string, string> };
    expect(authPackageJson.dependencies?.['better-auth']).toBeTruthy();
    expect(authPackageJson.dependencies?.['@project/db']).toBeTruthy();
    expect(authPackageJson.dependencies?.['@project/config']).toBeTruthy();

    const apiPackageJson = JSON.parse(
      readFileSync(path.join(repoRoot, 'apps/api/package.json'), 'utf8'),
    ) as { dependencies?: Record<string, string> };
    expect(apiPackageJson.dependencies?.['@project/auth']).toBeTruthy();
  });

  it('defines account, workspace, and device management boundaries', () => {
    expect(existsSync(path.join(repoRoot, 'packages/db/src/schema/devices.ts'))).toBe(true);
    expect(
      existsSync(path.join(repoRoot, 'packages/db/src/repositories/personal-workspace.ts')),
    ).toBe(true);
    expect(existsSync(path.join(repoRoot, 'apps/api/src/modules/account/account-routes.ts'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'apps/api/src/modules/devices/device-routes.ts'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'apps/api/src/modules/sessions/session-routes.ts'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'docs/architecture/account-and-workspaces.md'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'docs/architecture/device-management.md'))).toBe(true);
    expect(
      existsSync(path.join(repoRoot, 'docs/development/account-and-device-development.md')),
    ).toBe(true);
    expect(
      existsSync(path.join(repoRoot, 'docs/decisions/0009-account-workspace-device-management.md')),
    ).toBe(true);
  });

  it('defines customer web application boundaries', () => {
    expect(existsSync(path.join(repoRoot, 'apps/web/src/lib/auth/auth-client.ts'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'apps/web/src/lib/api/api-client.ts'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'apps/web/src/app/(application)/app/page.tsx'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'docs/architecture/customer-web-application.md'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'docs/development/web-development.md'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/decisions/0010-customer-web-auth-portal.md'))).toBe(
      true,
    );

    const webPackageJson = JSON.parse(
      readFileSync(path.join(repoRoot, 'apps/web/package.json'), 'utf8'),
    ) as { dependencies?: Record<string, string> };
    expect(webPackageJson.dependencies?.['better-auth']).toBeTruthy();
    expect(webPackageJson.dependencies?.['@project/db']).toBeUndefined();
    expect(webPackageJson.dependencies?.['@project/auth']).toBeUndefined();
  });

  it('defines admin authorization foundation boundaries', () => {
    expect(existsSync(path.join(repoRoot, 'packages/db/src/schema/admin-users.ts'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'packages/db/src/schema/admin-audit-logs.ts'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'packages/db/src/cli/admin-bootstrap.ts'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'apps/api/src/modules/admin/admin-routes.ts'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'apps/admin/src/lib/auth/auth-client.ts'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'apps/admin/src/app/(protected)/admin/page.tsx'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'docs/architecture/admin-authorization.md'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/architecture/admin-audit.md'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/development/admin-development.md'))).toBe(true);
    expect(
      existsSync(path.join(repoRoot, 'docs/decisions/0011-admin-authorization-foundation.md')),
    ).toBe(true);

    const rootPackageJson = JSON.parse(
      readFileSync(path.join(repoRoot, 'package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> };
    expect(rootPackageJson.scripts?.['admin:bootstrap']).toBeTruthy();

    const adminPackageJson = JSON.parse(
      readFileSync(path.join(repoRoot, 'apps/admin/package.json'), 'utf8'),
    ) as { dependencies?: Record<string, string> };
    expect(adminPackageJson.dependencies?.['better-auth']).toBeTruthy();
    expect(adminPackageJson.dependencies?.['@project/db']).toBeUndefined();
    expect(adminPackageJson.dependencies?.['@project/auth']).toBeUndefined();
  });

  it('defines electron desktop foundation boundaries', () => {
    expect(existsSync(path.join(repoRoot, 'apps/desktop/src/main/index.ts'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'apps/desktop/src/preload/index.ts'))).toBe(true);
    expect(
      existsSync(
        path.join(
          repoRoot,
          'apps/desktop/src/renderer/features/assistant-shell/components/assistant-shell.tsx',
        ),
      ),
    ).toBe(true);
    expect(existsSync(path.join(repoRoot, 'apps/desktop/electron-builder.yml'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/architecture/electron-architecture.md'))).toBe(
      true,
    );
    expect(existsSync(path.join(repoRoot, 'docs/development/desktop-development.md'))).toBe(true);
    expect(
      existsSync(path.join(repoRoot, 'docs/decisions/0013-electron-desktop-foundation.md')),
    ).toBe(true);
    expect(
      existsSync(path.join(repoRoot, 'docs/decisions/0014-electron-desktop-authentication.md')),
    ).toBe(true);
    expect(
      existsSync(path.join(repoRoot, 'docs/decisions/0015-authenticated-realtime-protocol.md')),
    ).toBe(true);
    expect(
      existsSync(path.join(repoRoot, 'docs/decisions/0016-live-microphone-transcription.md')),
    ).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/architecture/realtime-protocol.md'))).toBe(true);
    expect(existsSync(path.join(repoRoot, 'docs/architecture/live-transcription.md'))).toBe(true);

    expect(existsSync(path.join(repoRoot, 'apps/desktop/src/main/auth/auth-handlers.ts'))).toBe(
      true,
    );
    expect(
      existsSync(
        path.join(repoRoot, 'apps/desktop/src/renderer/features/auth/components/sign-in-form.tsx'),
      ),
    ).toBe(true);

    const rootPackageJson = JSON.parse(
      readFileSync(path.join(repoRoot, 'package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> };
    expect(rootPackageJson.scripts?.['desktop:test']).toBeTruthy();
    expect(rootPackageJson.scripts?.['desktop:package']).toBeTruthy();

    const desktopPackageJson = JSON.parse(
      readFileSync(path.join(repoRoot, 'apps/desktop/package.json'), 'utf8'),
    ) as { dependencies?: Record<string, string> };
    expect(desktopPackageJson.dependencies?.['@project/ui']).toBeTruthy();
    expect(desktopPackageJson.dependencies?.['@project/db']).toBeUndefined();
    expect(desktopPackageJson.dependencies?.['@project/redis']).toBeUndefined();
    expect(desktopPackageJson.dependencies?.['@project/queue']).toBeUndefined();
    expect(desktopPackageJson.dependencies?.['@project/auth']).toBeUndefined();

    const preloadSource = readFileSync(
      path.join(repoRoot, 'apps/desktop/src/preload/index.ts'),
      'utf8',
    );
    expect(preloadSource).toContain("exposeInMainWorld('desktopAPI'");
    expect(preloadSource).not.toContain('ipcRenderer');
  });
});

describe('dependency direction', () => {
  it('shared packages do not depend on applications', () => {
    for (const pkg of requiredPackages) {
      const packageJsonPath = path.join(repoRoot, 'packages', pkg, 'package.json');
      const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        peerDependencies?: Record<string, string>;
      };

      const allDeps = {
        ...packageJson.dependencies,
        ...packageJson.devDependencies,
        ...packageJson.peerDependencies,
      };

      for (const dependencyName of Object.keys(allDeps)) {
        expect(dependencyName.startsWith('@project/api')).toBe(false);
        expect(dependencyName.startsWith('@project/web')).toBe(false);
        expect(dependencyName.startsWith('@project/admin')).toBe(false);
        expect(dependencyName.startsWith('@project/desktop')).toBe(false);
        expect(dependencyName.startsWith('@project/worker')).toBe(false);
      }
    }
  });

  it('workspace packages resolve with the @project scope', () => {
    const rootPackageJson = JSON.parse(
      readFileSync(path.join(repoRoot, 'package.json'), 'utf8'),
    ) as { packageManager?: string };

    expect(rootPackageJson.packageManager?.startsWith('pnpm@')).toBe(true);

    for (const pkg of requiredPackages) {
      const packageJson = JSON.parse(
        readFileSync(path.join(repoRoot, 'packages', pkg, 'package.json'), 'utf8'),
      ) as { name: string };
      expect(packageJson.name).toBe(`@project/${pkg}`);
    }
  });
});

describe('circular shared-package dependencies', () => {
  it('does not introduce cycles among shared packages', () => {
    const graph = new Map<string, string[]>();

    for (const pkg of requiredPackages) {
      const packageJson = JSON.parse(
        readFileSync(path.join(repoRoot, 'packages', pkg, 'package.json'), 'utf8'),
      ) as {
        name: string;
        dependencies?: Record<string, string>;
      };

      const workspaceDeps = Object.keys(packageJson.dependencies ?? {}).filter((name) =>
        name.startsWith('@project/'),
      );
      graph.set(packageJson.name, workspaceDeps);
    }

    const visiting = new Set<string>();
    const visited = new Set<string>();

    const visit = (node: string): void => {
      if (visited.has(node)) {
        return;
      }
      if (visiting.has(node)) {
        throw new Error(`Circular dependency detected at ${node}`);
      }

      visiting.add(node);
      for (const next of graph.get(node) ?? []) {
        visit(next);
      }
      visiting.delete(node);
      visited.add(node);
    };

    for (const node of graph.keys()) {
      expect(() => visit(node)).not.toThrow();
    }
  });
});
