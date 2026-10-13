import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { expect, test, _electron as electron } from '@playwright/test';

import { E2E_PASSWORD, uniqueEmail } from './helpers/e2e-env.js';

const require = createRequire(import.meta.url);
const desktopRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electronExecutable = require('electron') as string;
const apiPort = Number(process.env.API_E2E_PORT ?? 3031);
const apiOrigin = `http://localhost:${apiPort}`;
const authOrigin = 'http://localhost:5173';

async function registerViaApi(email: string): Promise<void> {
  const response = await fetch(`${apiOrigin}/api/v1/auth/sign-up/email`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: authOrigin,
    },
    body: JSON.stringify({ email, password: E2E_PASSWORD, name: 'Desktop E2E' }),
  });
  if (!response.ok) {
    throw new Error(`Desktop E2E sign-up failed (${response.status})`);
  }
}

test.describe('Electron desktop authentication', () => {
  test('launches, signs in against the API, shows the shell, and signs out', async () => {
    const email = uniqueEmail('desktop.e2e');
    await registerViaApi(email);

    const launchEnv = {
      ...process.env,
      DESKTOP_API_URL: apiOrigin,
      DESKTOP_WEB_URL: 'http://localhost:3000',
      DESKTOP_AUTH_ORIGIN: authOrigin,
      DESKTOP_UPDATES_ENABLED: 'false',
    };
    delete launchEnv.VITE_DEV_SERVER_URL;
    delete launchEnv.ELECTRON_RUN_AS_NODE;

    const app = await electron.launch({
      executablePath: electronExecutable,
      args: ['.'],
      cwd: desktopRoot,
      env: launchEnv,
    });

    try {
      const window = await app.firstWindow({ timeout: 60_000 });
      await expect(window.getByRole('button', { name: 'Sign in' })).toBeVisible({
        timeout: 30_000,
      });

      await window.getByRole('textbox', { name: /^Email/i }).fill(email);
      await window.getByRole('textbox', { name: /^Password/i }).fill(E2E_PASSWORD);
      await window.getByRole('button', { name: 'Sign in' }).click();

      await expect(window.getByRole('button', { name: 'Start listening' })).toBeVisible({
        timeout: 30_000,
      });
      await expect(window.getByRole('button', { name: 'Settings' })).toBeVisible();

      await window.getByRole('button', { name: /^Settings$/i }).click();
      await expect(window.getByLabel(/Automatic answers/i)).toBeVisible({ timeout: 15_000 });
      // Toggle settings closed to return to the assistant shell.
      await window.getByRole('button', { name: /^Settings$/i }).click();
      await expect(window.getByRole('button', { name: /Start listening/i })).toBeVisible();

      await window.getByRole('button', { name: 'Profile' }).click();
      await window.getByRole('menuitem', { name: 'Sign out' }).click();

      await expect(window.getByRole('button', { name: 'Sign in' })).toBeVisible({
        timeout: 20_000,
      });
      await expect(window.getByText(/Use your existing account/i)).toBeVisible();
    } finally {
      await app.close();
    }
  });
});
