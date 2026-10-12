import type { DesktopConfig } from '../config/desktop-config.js';
import { getDesktopAuthSession } from '../auth/auth-session.js';
import { mainLogger } from '../lib/logger.js';

const REQUEST_TIMEOUT_MS = 12_000;

export interface DesktopProductAnalyticsEvent {
  readonly eventId: string;
  readonly name: string;
  readonly schemaVersion: '1';
  readonly surface: 'desktop';
  readonly occurredAt?: string;
  readonly properties: Record<string, unknown>;
}

async function apiFetch(
  config: DesktopConfig,
  options: {
    method: 'GET' | 'POST' | 'PATCH';
    path: string;
    body?: Record<string, unknown>;
  },
): Promise<{ ok: boolean; status: number; bodyText: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const headers: Record<string, string> = {
      accept: 'application/json',
      origin: config.authRequestOrigin,
      'x-client-surface': 'desktop',
    };
    if (options.body !== undefined) {
      headers['content-type'] = 'application/json';
    }
    const response = await getDesktopAuthSession().fetch(`${config.apiOrigin}${options.path}`, {
      method: options.method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
      credentials: 'include',
    });
    return {
      ok: response.ok,
      status: response.status,
      bodyText: await response.text(),
    };
  } catch (error) {
    mainLogger.warn('Desktop product-analytics request failed', {
      path: options.path,
      reason: error instanceof Error ? error.name : 'unknown',
    });
    return { ok: false, status: 0, bodyText: '' };
  } finally {
    clearTimeout(timeout);
  }
}

export async function getProductAnalyticsConsent(
  config: DesktopConfig,
): Promise<{ ok: true; enabled: boolean } | { ok: false }> {
  const response = await apiFetch(config, {
    method: 'GET',
    path: `${config.apiV1Prefix}/me/privacy/analytics`,
  });
  if (!response.ok) {
    return { ok: false };
  }
  try {
    const json = JSON.parse(response.bodyText) as { data?: { enabled?: unknown } };
    return { ok: true, enabled: Boolean(json.data?.enabled) };
  } catch {
    return { ok: false };
  }
}

export async function setProductAnalyticsConsent(
  config: DesktopConfig,
  enabled: boolean,
): Promise<{ ok: true; enabled: boolean } | { ok: false; message: string }> {
  const response = await apiFetch(config, {
    method: 'PATCH',
    path: `${config.apiV1Prefix}/me/privacy/analytics`,
    body: { enabled },
  });
  if (!response.ok) {
    return { ok: false, message: 'Unable to update product analytics preference.' };
  }
  try {
    const json = JSON.parse(response.bodyText) as { data?: { enabled?: unknown } };
    return { ok: true, enabled: Boolean(json.data?.enabled) };
  } catch {
    return { ok: false, message: 'Unexpected product analytics response.' };
  }
}

export async function ingestProductAnalyticsEvents(
  config: DesktopConfig,
  events: readonly DesktopProductAnalyticsEvent[],
): Promise<void> {
  if (events.length === 0) {
    return;
  }
  const response = await apiFetch(config, {
    method: 'POST',
    path: `${config.apiV1Prefix}/me/product-analytics/events`,
    body: { events },
  });
  if (!response.ok) {
    mainLogger.warn('Desktop product-analytics ingest failed', { status: response.status });
  }
}
