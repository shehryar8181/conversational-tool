import { expect, test } from '@playwright/test';

import { registerAccount } from './helpers/auth.js';
import { uniqueEmail } from './helpers/e2e-env.js';

test.describe('Marketing and responsive shell', () => {
  test('loads the marketing home page with primary navigation', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: /sign in|log in/i }).first()).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/Application error|Unhandled Runtime/i);
  });

  test('keeps essential authenticated navigation usable at a narrow viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const email = uniqueEmail('web.mobile');
    await registerAccount(page, { email });

    const menu = page.getByRole('button', { name: 'Menu' });
    await expect(menu).toBeVisible();
    await menu.click();
    await expect(page.locator('#app-sidebar')).toHaveAttribute('data-open', 'true');

    const appNav = page.getByRole('navigation', { name: 'Application' });
    const accountLink = appNav.getByRole('link', { name: 'Account', exact: true });
    await expect(accountLink).toBeVisible();
    await Promise.all([
      page.waitForURL(/\/app\/account\/?$/, { timeout: 15_000 }),
      accountLink.click(),
    ]);
    await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();

    // Drawer closes on route change; off-canvas sidebar must not leave a second Sign out.
    await expect(page.locator('#app-sidebar')).toHaveAttribute('data-open', 'false');
    const signOut = page.getByRole('button', { name: 'Sign out' });
    await expect(signOut).toHaveCount(1);
    await expect(signOut).toBeVisible();
  });
});

