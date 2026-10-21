import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';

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
    body: JSON.stringify({ email, password: E2E_PASSWORD, name: 'Desktop Lifecycle' }),
  });
  if (!response.ok) {
    throw new Error(`Desktop E2E sign-up failed (${response.status})`);
  }
}

async function launchDesktop(): Promise<{ app: ElectronApplication; window: Page }> {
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
  const window = await app.firstWindow({ timeout: 60_000 });
  return { app, window };
}

async function signIn(window: Page, email: string, password = E2E_PASSWORD): Promise<void> {
  await expect(window.getByRole('button', { name: 'Sign in' })).toBeVisible({ timeout: 30_000 });
  await window.getByRole('textbox', { name: /^Email/i }).fill(email);
  await window.getByRole('textbox', { name: /^Password/i }).fill(password);
  await window.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('Electron desktop lifecycle', () => {
  test('rejects invalid credentials without exposing the assistant shell', async () => {
    const email = uniqueEmail('desktop.bad');
    await registerViaApi(email);
    const { app, window } = await launchDesktop();

    try {
      await signIn(window, email, 'WRONG_PASSWORD_xx99');
      await expect(window.getByText(/Unable to sign in|Invalid|credentials|failed/i).first()).toBeVisible({
        timeout: 20_000,
      });
      await expect(window.getByRole('button', { name: 'Start listening' })).toHaveCount(0);
      await expect(window.getByRole('button', { name: 'Sign in' })).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('persists assistance settings across settings open/close in the same session', async () => {
    const email = uniqueEmail('desktop.settings');
    await registerViaApi(email);
    const { app, window } = await launchDesktop();

    try {
      await signIn(window, email);
      await expect(window.getByRole('button', { name: 'Start listening' })).toBeVisible({
        timeout: 30_000,
      });

      await window.getByRole('button', { name: /^Settings$/i }).click();
      await expect(window.getByLabel(/Automatic answers/i)).toBeVisible({ timeout: 15_000 });

      // Response style: switch away from the default Concise when available.
      const detailed = window.getByRole('radio', { name: /Detailed/i });
      if (await detailed.count()) {
        await detailed.click();
      } else {
        const balanced = window.getByRole('button', { name: /Balanced/i });
        await expect(balanced).toBeVisible();
        await balanced.click();
      }

      await window.getByRole('button', { name: /^Settings$/i }).click();
      await expect(window.getByRole('button', { name: /Start listening/i })).toBeVisible();

      await window.getByRole('button', { name: /^Settings$/i }).click();
      await expect(window.getByLabel(/Automatic answers/i)).toBeVisible({ timeout: 15_000 });
      const detailedAgain = window.getByRole('radio', { name: /Detailed/i });
      if (await detailedAgain.count()) {
        await expect(detailedAgain).toBeChecked();
      } else {
        await expect(window.getByRole('button', { name: /Balanced/i })).toHaveAttribute(
          'aria-pressed',
          'true',
        );
      }
    } finally {
      await app.close();
    }
  });

  test('sign-out after shell load returns to the auth gate on relaunch of a fresh window', async () => {
    const email = uniqueEmail('desktop.relaunch');
    await registerViaApi(email);
    const first = await launchDesktop();

    try {
      await signIn(first.window, email);
      await expect(first.window.getByRole('button', { name: 'Start listening' })).toBeVisible({
        timeout: 30_000,
      });
      await first.window.getByRole('button', { name: 'Profile' }).click();
      await first.window.getByRole('menuitem', { name: 'Sign out' }).click();
      await expect(first.window.getByRole('button', { name: 'Sign in' })).toBeVisible({
        timeout: 20_000,
      });
    } finally {
      await first.app.close();
    }

    const second = await launchDesktop();
    try {
      await expect(second.window.getByRole('button', { name: 'Sign in' })).toBeVisible({
        timeout: 30_000,
      });
      await expect(second.window.getByRole('button', { name: 'Start listening' })).toHaveCount(0);
      await expect(second.window.getByText(/Use your existing account/i)).toBeVisible();
    } finally {
      await second.app.close();
    }
  });
});
