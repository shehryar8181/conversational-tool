import { expect, type Page } from '@playwright/test';

import { E2E_PASSWORD } from './e2e-env.js';

async function waitForAuthForm(page: Page, submitName: string): Promise<void> {
  await expect(page.locator('form[data-hydrated="true"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: submitName })).toBeEnabled({ timeout: 15_000 });
}

export async function registerAccount(
  page: Page,
  input: { email: string; name?: string; password?: string },
): Promise<void> {
  const password = input.password ?? E2E_PASSWORD;
  await page.goto('/register');
  await waitForAuthForm(page, 'Create account');
  await page.getByRole('textbox', { name: /Display name/i }).fill(input.name ?? 'E2E User');
  await page.getByRole('textbox', { name: /^Email/i }).fill(input.email);
  await page.getByRole('textbox', { name: /^Password/i }).fill(password);
  await page.getByRole('textbox', { name: /Confirm password/i }).fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app/, { timeout: 45_000 });
  await expect(page.getByText(input.email).first()).toBeVisible({ timeout: 15_000 });
}

export async function signInAccount(
  page: Page,
  input: { email: string; password?: string },
): Promise<void> {
  const password = input.password ?? E2E_PASSWORD;
  await page.goto('/login');
  await waitForAuthForm(page, 'Sign in');
  await page.getByRole('textbox', { name: /^Email/i }).fill(input.email);
  await page.getByRole('textbox', { name: /^Password/i }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/app/, { timeout: 45_000 });
}
