import { expect, test } from '@playwright/test';

function uniqueEmail(): string {
  return `web.e2e.${Date.now()}.${Math.floor(Math.random() * 10_000)}@example.com`;
}

const password = 'FAKE_PASSWORD_ok12';

test.describe('Customer account portal', () => {
  test('registers, manages account, and signs out', async ({ page, request }) => {
    const email = uniqueEmail();

    await page.goto('/register');

    await page.getByLabel('Display name').fill('E2E User');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page).toHaveURL(/\/app/);
    await expect(page.getByText(email).first()).toBeVisible();

    await page.getByRole('link', { name: 'Account' }).click();
    await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible();
    await page.getByRole('link', { name: 'Account information' }).first().click();
    await expect(page.getByRole('heading', { name: 'Account information' })).toBeVisible();
    await page.getByLabel('Display name').fill('E2E Updated');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Profile updated.')).toBeVisible();

    await page.getByRole('link', { name: 'Workspaces' }).click();
    await expect(page.getByRole('heading', { name: 'Workspaces' })).toBeVisible();
    await expect(page.getByText('PERSONAL', { exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('OWNER', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Sessions' }).click();
    await expect(page.getByText('Current')).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/session_token|tokenHash|"token"/i);

    await page.getByRole('link', { name: 'Devices' }).click();
    await expect(page.getByText(/No registered devices/i)).toBeVisible();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/app');
    await expect(page).toHaveURL(/\/login/);

    const apiPort = Number(process.env.API_E2E_PORT ?? 3011);
    const apiOrigin = `http://localhost:${apiPort}`;
    const unauthenticated = await request.get(`${apiOrigin}/api/v1/me`);
    expect(unauthenticated.status()).toBe(401);
  });

  test('isolates accounts across users', async ({ browser }) => {
    const emailA = uniqueEmail();
    const emailB = uniqueEmail();

    async function register(contextEmail: string) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto('/register');
      await page.getByLabel('Display name').fill('User');
      await page.getByLabel('Email').fill(contextEmail);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByLabel('Confirm password').fill(password);
      await page.getByRole('button', { name: 'Create account' }).click();
      await expect(page).toHaveURL(/\/app/);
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
});
