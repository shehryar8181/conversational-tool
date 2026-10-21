import { expect, test } from '@playwright/test';

import { E2E_PASSWORD, uniqueEmail } from './helpers/e2e-env.js';
import { grantSuperAdminForEmail } from './helpers/grant-admin.js';

const apiPort = Number(process.env.API_E2E_PORT ?? 3021);
const apiOrigin = `http://localhost:${apiPort}`;

async function registerViaApi(email: string, name: string): Promise<void> {
  const response = await fetch(`${apiOrigin}/api/v1/auth/sign-up/email`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: `http://localhost:${process.env.ADMIN_E2E_PORT ?? 3020}`,
    },
    body: JSON.stringify({ email, password: E2E_PASSWORD, name }),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Sign-up failed (${response.status}): ${body.slice(0, 200)}`);
  }
}

test.describe('Administrator access journeys', () => {
  test('bootstrapped admin can sign in and open users directory', async ({ page }) => {
    const email = uniqueEmail('admin.e2e');
    await registerViaApi(email, 'Admin E2E');
    await grantSuperAdminForEmail(email);

    await page.goto('/login');
    await expect(page.locator('form[data-hydrated="true"]')).toBeVisible({ timeout: 30_000 });
    await page.getByRole('textbox', { name: /^Email/i }).fill(email);
    await page.getByRole('textbox', { name: /^Password/i }).fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/admin/, { timeout: 45_000 });
    // Prefer the persistent desktop sidebar; the mobile Sheet also mounts an AdminNav
    // and must not steal the click when both are present in the accessibility tree.
    const usersLink = page
      .getByRole('complementary', { name: 'Administration' })
      .getByRole('link', { name: 'Users' });
    await expect(usersLink).toBeVisible();
    await usersLink.click();
    await expect(page).toHaveURL(/\/admin\/users/, { timeout: 15_000 });
    const search = page.getByRole('form', { name: 'Search users' });
    await expect(search).toBeVisible();
    await search.getByPlaceholder('email or name').fill(email);
    await search.getByRole('button', { name: /^Search$/i }).click();
    await expect(page.getByText(email).first()).toBeVisible({ timeout: 15_000 });
  });

  test('ordinary authenticated users are denied the admin console', async ({ page }) => {
    const email = uniqueEmail('admin.denied');
    await registerViaApi(email, 'Customer E2E');

    await page.goto('/login');
    await expect(page.locator('form[data-hydrated="true"]')).toBeVisible({ timeout: 30_000 });
    await page.getByRole('textbox', { name: /^Email/i }).fill(email);
    await page.getByRole('textbox', { name: /^Password/i }).fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/access-denied/, { timeout: 45_000 });
    await expect(page.getByText('Access denied').first()).toBeVisible();
    await expect(
      page.getByText(/not authorized to access the internal administration system/i),
    ).toBeVisible();
  });

  test('anonymous visitors cannot open protected admin routes', async ({ page }) => {
    await page.goto('/admin/users');
    await expect(page).toHaveURL(/\/login/);
  });

  test('admin session survives nested users navigation and refresh', async ({ page }) => {
    const email = uniqueEmail('admin.refresh');
    await registerViaApi(email, 'Admin Refresh');
    await grantSuperAdminForEmail(email);

    await page.goto('/login');
    await expect(page.locator('form[data-hydrated="true"]')).toBeVisible({ timeout: 30_000 });
    await page.getByRole('textbox', { name: /^Email/i }).fill(email);
    await page.getByRole('textbox', { name: /^Password/i }).fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin/, { timeout: 45_000 });

    await page.goto('/admin/users');
    await expect(page).toHaveURL(/\/admin\/users/);
    await page.reload();
    await expect(page).toHaveURL(/\/admin\/users/);
    await expect(
      page.getByRole('complementary', { name: 'Administration' }).getByRole('link', { name: 'Users' }),
    ).toBeVisible();
  });
});
