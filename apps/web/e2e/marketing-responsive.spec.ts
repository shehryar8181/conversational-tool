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
    if (await menu.isVisible()) {
      await menu.click();
    }
    await page
      .getByRole('navigation', { name: 'Application' })
      .getByRole('link', { name: 'Account' })
      .click();
    await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });
});

