import { expect, test } from '@playwright/test';

import { registerAccount } from './helpers/auth.js';
import { E2E_PASSWORD, uniqueEmail } from './helpers/e2e-env.js';

test.describe('Customer account portal', () => {
  test('registers, manages account, and signs out', async ({ page, request }) => {
    const email = uniqueEmail('web.e2e');

    await registerAccount(page, { email, name: 'E2E User' });
    await expect(page.getByText(email).first()).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Application' })
      .getByRole('link', { name: 'Account' })
      .click();
    await expect(page).toHaveURL(/\/app\/account(?:\/)?$/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible();

    await page.getByRole('link', { name: 'Account information' }).first().click();
    await expect(page).toHaveURL(/\/app\/account\/profile/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Account information' })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByLabel('Display name').fill('E2E Updated');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Profile updated.')).toBeVisible({ timeout: 15_000 });

    await page
      .getByRole('navigation', { name: 'Application' })
      .getByRole('link', { name: 'Workspaces' })
      .click();
    await expect(page).toHaveURL(/\/app\/workspaces/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Workspaces' })).toBeVisible();
    await expect(page.getByText('PERSONAL', { exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('OWNER', { exact: true })).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Application' })
      .getByRole('link', { name: 'Sessions' })
      .click();
    await expect(page).toHaveURL(/\/app\/sessions/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Sessions' })).toBeVisible();
    // Signed-in browser session must appear as Current after the list loads.
    await expect(page.getByText('Current', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('body')).not.toContainText(/session_token|tokenHash|"token"/i);

    await page
      .getByRole('navigation', { name: 'Application' })
      .getByRole('link', { name: 'Devices' })
      .click();
    await expect(page).toHaveURL(/\/app\/devices/, { timeout: 15_000 });
    await expect(page.getByText(/No registered devices/i)).toBeVisible({ timeout: 15_000 });

    await page
      .getByRole('navigation', { name: 'Application' })
      .getByRole('button', { name: 'Sign out' })
      .click();
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });

    await page.goto('/app');
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });

    const apiPort = Number(process.env.API_E2E_PORT ?? 3011);
    const apiOrigin = `http://localhost:${apiPort}`;
    const unauthenticated = await request.get(`${apiOrigin}/api/v1/me`);
    expect(unauthenticated.status()).toBe(401);
  });

  test('isolates accounts across users', async ({ browser }) => {
    const emailA = uniqueEmail('web.iso.a');
    const emailB = uniqueEmail('web.iso.b');

    async function register(contextEmail: string) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await registerAccount(page, { email: contextEmail, name: 'User' });
      return { context, page };
    }

    const userA = await register(emailA);
    const userB = await register(emailB);

    await userA.page.goto('/app/account');
    await expect(userA.page.getByText(emailA).first()).toBeVisible();
    await expect(userA.page.getByText(emailB)).toHaveCount(0);

    await userB.page.goto('/app/account');
    await expect(userB.page.getByText(emailB).first()).toBeVisible();
    await expect(userB.page.getByText(emailA)).toHaveCount(0);

    await userA.context.close();
    await userB.context.close();
  });

  test('rejects invalid credentials safely', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('form[data-hydrated="true"]')).toBeVisible({ timeout: 30_000 });
    await page.getByRole('textbox', { name: /^Email/i }).fill('missing.user@example.com');
    await page.getByRole('textbox', { name: /^Password/i }).fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText(/Unable to sign in|Invalid|credentials/i).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator('body')).not.toContainText(/stack|BETTER_AUTH_SECRET|password hash/i);
  });
});
