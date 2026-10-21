import { expect, test } from '@playwright/test';

import { registerAccount } from './helpers/auth.js';
import { uniqueEmail } from './helpers/e2e-env.js';

test.describe('Preferences, profile, privacy, and usage', () => {
  test('keeps analytics off by default and persists an explicit enable toggle', async ({ page }) => {
    const email = uniqueEmail('web.prefs');
    await registerAccount(page, { email });

    await page.goto('/app/account/preferences');
    await expect(page.getByRole('heading', { name: 'Preferences' })).toBeVisible();
    await expect(page.getByText(/Off \(default\)/i).first()).toBeVisible();

    await page.getByRole('button', { name: 'Enable product analytics' }).click();
    await expect(page.getByText(/Status:\s*On/i)).toBeVisible({ timeout: 15_000 });

    await page.reload();
    await expect(page.getByText(/Status:\s*On/i)).toBeVisible();

    await page.getByRole('button', { name: 'Disable product analytics' }).click();
    await expect(page.getByText(/Off \(default\)/i).first()).toBeVisible({ timeout: 15_000 });
  });

  test('saves professional profile fields for the signed-in user', async ({ page }) => {
    const email = uniqueEmail('web.profile');
    await registerAccount(page, { email });

    await page.goto('/app/account/professional-profile');
    await page.getByLabel('Professional summary').fill('Synthetic E2E profile summary.');
    await page.getByLabel('Current role').fill('Software engineer');
    await page.getByLabel('Industry').fill('Technology');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText(/Professional profile saved/i)).toBeVisible({ timeout: 15_000 });

    await page.reload();
    await expect(page.getByLabel('Professional summary')).toHaveValue(
      'Synthetic E2E profile summary.',
    );
    await expect(page.getByLabel('Current role')).toHaveValue('Software engineer');
  });

  test('opens privacy controls and usage summary without leaking secrets', async ({ page }) => {
    const email = uniqueEmail('web.privacy');
    await registerAccount(page, { email });

    await page.goto('/app/account/privacy');
    await expect(page.getByRole('heading', { name: 'Privacy & data' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Request export' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/OPENAI_API_KEY|BETTER_AUTH_SECRET/i);

    await page.getByRole('button', { name: 'Request export' }).click();
    await expect(page.getByText(/export|processing|queued|ready|requested/i).first()).toBeVisible({
      timeout: 20_000,
    });

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Privacy & data' })).toBeVisible();
    await expect(page.getByText(/requested|processing|queued|ready|failed/i).first()).toBeVisible({
      timeout: 20_000,
    });
    // CardTitle is not always exposed as a heading role; assert the destructive control.
    await expect(page.getByText('Delete account', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Delete my account/i })).toBeVisible();

    await page.goto('/app/account/usage');
    await expect(page.getByRole('heading', { name: 'AI usage & access' })).toBeVisible();
    await expect(page.getByText(/Usage summary/i)).toBeVisible();
  });
});
