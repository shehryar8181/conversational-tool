'use client';

import { useCallback, useEffect, useState } from 'react';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@project/ui';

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
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Product analytics</CardTitle>
        <CardDescription>
          Optional first-party adoption metrics. Off by default. Never includes prompts, transcripts,
          screenshots, or resume contents. Disabling stops future collection; account deletion removes
          retained events.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Preference update failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Status:{' '}
          <strong className="text-foreground">
            {loading ? 'Loading…' : enabled ? 'On' : 'Off (default)'}
          </strong>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            disabled={loading || pending || enabled}
            onClick={() => void onToggle(true)}
          >
            Enable
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loading || pending || !enabled}
            onClick={() => void onToggle(false)}
          >
            Disable
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
