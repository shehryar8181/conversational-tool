import { expect, test } from '@playwright/test';

import { registerAccount, signInAccount } from './helpers/auth.js';
import { E2E_PASSWORD, uniqueEmail } from './helpers/e2e-env.js';

const apiPort = Number(process.env.API_E2E_PORT ?? 3011);
const webPort = Number(process.env.WEB_E2E_PORT ?? 3010);
const apiOrigin = `http://localhost:${apiPort}`;
const webOrigin = `http://localhost:${webPort}`;

test.describe('Session consistency and portal/API agreement', () => {
  test('usage page displays the same entitlement policy as the authenticated API', async ({
    page,
    context,
  }) => {
    const email = uniqueEmail('web.usage.agree');
    await registerAccount(page, { email });

    await page.goto('/app/account/usage');
    await expect(page.getByRole('heading', { name: 'AI usage & access' })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(/Usage summary/i)).toBeVisible();
    await expect(page.getByText(/Policy:.*\(default\)/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Provider attempts:\s*0/i)).toBeVisible();

    const cookies = await context.cookies(apiOrigin);
    const cookieHeader = cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
    expect(cookieHeader.length).toBeGreaterThan(0);

    const entitlements = await page.request.get(`${apiOrigin}/api/v1/me/entitlements`, {
      headers: { cookie: cookieHeader, origin: webOrigin },
    });
    expect(entitlements.status()).toBe(200);
    const entitlementBody = (await entitlements.json()) as {
      data: { policyKey: string; policyName: string };
    };
    expect(entitlementBody.data.policyKey).toBe('default');
    await expect(page.getByText(new RegExp(`\\(${entitlementBody.data.policyKey}\\)`))).toBeVisible();

    const usage = await page.request.get(`${apiOrigin}/api/v1/me/usage/summary`, {
      headers: { cookie: cookieHeader, origin: webOrigin },
    });
    expect(usage.status()).toBe(200);
    const usageBody = (await usage.json()) as {
      data: { summary: { eventCount: number } };
    };
    expect(usageBody.data.summary.eventCount).toBe(0);

    await page.reload();
    await expect(page.getByText(/Provider attempts:\s*0/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Policy:.*\(default\)/i)).toBeVisible();
  });

  test('sequential accounts in one browser context do not leak the prior identity', async ({
    page,
  }) => {
    const emailA = uniqueEmail('web.seq.a');
    const emailB = uniqueEmail('web.seq.b');

    await registerAccount(page, { email: emailA, name: 'Seq A' });
    await page.goto('/app/account');
    await expect(page.getByText(emailA).first()).toBeVisible();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });

    await registerAccount(page, { email: emailB, name: 'Seq B' });
    await page.goto('/app/account');
    await expect(page.getByText(emailB).first()).toBeVisible();
    await expect(page.getByText(emailA)).toHaveCount(0);

    await page.goto('/app/account/usage');
    await expect(page.getByText(/Policy:.*\(default\)/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(emailA)).toHaveCount(0);
  });

  test('nested route refresh stays authenticated and sign-out blocks further access', async ({
    page,
    request,
  }) => {
    const email = uniqueEmail('web.nested');
    await registerAccount(page, { email });

    await page.goto('/app/account/professional-profile');
    await expect(page.getByRole('heading', { name: /Professional profile/i })).toBeVisible({
      timeout: 15_000,
    });
    await page.reload();
    await expect(page).toHaveURL(/\/app\/account\/professional-profile/);
    await expect(page.getByRole('heading', { name: /Professional profile/i })).toBeVisible();

    await page.goto('/app/account/billing');
    await expect(page.getByRole('heading', { name: 'Billing' })).toBeVisible({ timeout: 15_000 });
    await page.reload();
    await expect(page).toHaveURL(/\/app\/account\/billing/);
    await expect(page.getByText(/No subscription is linked/i)).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });

    await page.goto('/app/account/billing');
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });

    const unauthenticated = await request.get(`${apiOrigin}/api/v1/me`);
    expect(unauthenticated.status()).toBe(401);
  });

  test('rejects missing required fields on registration without creating a session', async ({
    page,
  }) => {
    await page.goto('/register');
    await expect(page.locator('form[data-hydrated="true"]')).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/register/);
    await page.goto('/app');
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
  });

  test('invalid credentials leave the user on login after a prior successful registration', async ({
    page,
  }) => {
    const email = uniqueEmail('web.badlogin');
    await registerAccount(page, { email });
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/login');
    await expect(page.locator('form[data-hydrated="true"]')).toBeVisible({ timeout: 30_000 });
    await page.getByRole('textbox', { name: /^Email/i }).fill(email);
    await page.getByRole('textbox', { name: /^Password/i }).fill('WRONG_PASSWORD_xx99');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText(/Unable to sign in|Invalid|credentials/i).first()).toBeVisible({
      timeout: 15_000,
    });

    await signInAccount(page, { email, password: E2E_PASSWORD });
    await expect(page.getByText(email).first()).toBeVisible();
  });
});
