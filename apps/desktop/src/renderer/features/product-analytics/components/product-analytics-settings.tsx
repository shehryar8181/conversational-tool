'use client';

import { useCallback, useEffect, useState } from 'react';

import { Alert, AlertDescription, AlertTitle, Switch } from '@project/ui';

import { SettingsRow } from '../../settings/components/settings-layout.js';
import { desktopProductAnalytics } from '../lib/product-analytics-tracker.js';

export function ProductAnalyticsSettings() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await desktopProductAnalytics.refreshConsent();
      setEnabled(next);
    } catch {
      setEnabled(false);
      desktopProductAnalytics.invalidateConsent(false);
      setError('Unable to load product analytics preference.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onToggle(next: boolean) {
    setPending(true);
    setError(null);
    try {
      const applied = await desktopProductAnalytics.setConsent(next);
      setEnabled(applied);
      if (!applied && next) {
        setError('Unable to enable product analytics.');
      }
    } catch {
      setError('Unable to update product analytics preference.');
    } finally {
      setPending(false);
    }
  }

  return (
    <SettingsRow
      title="Product analytics"
      htmlFor="settings-product-analytics"
      description={
        <>
          Optional first-party adoption metrics. Never includes prompts, transcripts, screenshots,
          or resume contents. Disabling stops future collection; account deletion removes retained
          events.
          <span className="mt-1.5 flex">
            <span className="cue-chip h-5 px-2 text-[10px]" data-tone={enabled ? 'ok' : undefined}>
              <span className="cue-dot" />
              {loading ? 'Loading…' : enabled ? 'On' : 'Off (default)'}
            </span>
          </span>
        </>
      }
      control={
        <Switch
          id="settings-product-analytics"
          checked={enabled}
          disabled={loading || pending}
          onCheckedChange={(next) => void onToggle(next)}
          aria-label="Product analytics"
        />
      }
    >
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Preference update failed</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </SettingsRow>
  );
}
