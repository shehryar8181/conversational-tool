import { expect, test } from '@playwright/test';

import { registerAccount, signInAccount } from './helpers/auth.js';
import { E2E_PASSWORD, uniqueEmail } from './helpers/e2e-env.js';

test.describe('Authentication session journeys', () => {
  test('signs in an existing account and preserves the session across navigation', async ({
    page,
  }) => {
    const email = uniqueEmail('web.login');
    await registerAccount(page, { email });
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);

    await signInAccount(page, { email, password: E2E_PASSWORD });
    await expect(page.getByText(email).first()).toBeVisible();
    await page
      .getByRole('navigation', { name: 'Application' })
      .getByRole('link', { name: 'Account' })
      .click();
    await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/app\/account/);
    await expect(page.getByText(email).first()).toBeVisible();
  });

  test('redirects unauthenticated users away from protected routes', async ({ page }) => {
    await page.goto('/app/account/privacy');
    await expect(page).toHaveURL(/\/login/, { timeout: 30_000 });
    await page.goto('/app/account/usage');
    await expect(page).toHaveURL(/\/login/, { timeout: 30_000 });
  });

  test('changes password through Security and can sign in with the new password', async ({
    page,
  }) => {
    const email = uniqueEmail('web.security');
    const nextPassword = 'FAKE_PASSWORD_ok99';
    await registerAccount(page, { email });

    await page.goto('/app/account/security');
    await expect(page.getByRole('heading', { name: /Security/i })).toBeVisible();
    await page.getByRole('textbox', { name: /Current password/i }).fill(E2E_PASSWORD);
    await page.getByRole('textbox', { name: /^New password/i }).fill(nextPassword);
    await page.getByRole('textbox', { name: /Confirm new password/i }).fill(nextPassword);
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByText(/Password updated/i)).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: 'Sign out' }).click();
    await signInAccount(page, { email, password: nextPassword });
    await expect(page.getByText(email).first()).toBeVisible();
  });
});
