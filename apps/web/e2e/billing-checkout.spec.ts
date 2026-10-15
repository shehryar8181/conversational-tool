import { expect, test } from '@playwright/test';

import { registerAccount } from './helpers/auth.js';
import { uniqueEmail } from './helpers/e2e-env.js';

test.describe('Account billing checkout entry', () => {
  test('shows billing portal, no-subscription state, and unavailable checkout without Paddle config', async ({
    page,
  }) => {
    const email = uniqueEmail('web.billing');
    await registerAccount(page, { email, name: 'Billing E2E' });

    await page
      .getByRole('navigation', { name: 'Application' })
      .getByRole('link', { name: 'Billing' })
      .click();
    await expect(page).toHaveURL(/\/app\/account\/billing/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Billing' })).toBeVisible();

    await expect(page.getByText(/No subscription is linked/i)).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByText(/not configured|unavailable|incomplete/i).first(),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('body')).not.toContainText(/PADDLE_API_KEY|pdl_ntfsec_/i);
  });
});
