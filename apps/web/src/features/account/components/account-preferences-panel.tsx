'use client';

import { SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
} from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { productAnalyticsService } from '../services/product-analytics-service';
import { professionalProfileService } from '../services/professional-profile-service';
import { productAnalyticsTracker } from '../../../lib/analytics/product-analytics-tracker';

export function AccountPreferencesPanel() {
  const [enabled, setEnabled] = useState(false);
  const [hasProfile, setHasProfile] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [analyticsPending, setAnalyticsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [result, analytics] = await Promise.all([
        professionalProfileService.get(signal),
        productAnalyticsService.getConsent(signal),
      ]);
      setHasProfile(result.profile !== null);
      setEnabled(result.personalizationEnabled);
      setAnalyticsEnabled(analytics.enabled);
      productAnalyticsTracker.invalidateConsent(analytics.enabled);
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      setError(toUserFacingApiMessage(err));
      productAnalyticsTracker.invalidateConsent(false);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function onToggle(next: boolean) {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const profile = await professionalProfileService.setPersonalization(next);
      setEnabled(profile.personalizationEnabled);
      setHasProfile(true);
      setSuccess(
        next
          ? 'Personalization enabled. Approved profile facts may be used in AI assistance.'
          : 'Personalization disabled. Profile facts will not be injected into AI requests.',
      );
    } catch (err) {
      setError(toUserFacingApiMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function onToggleAnalytics(next: boolean) {
    setAnalyticsPending(true);
    setError(null);
    setSuccess(null);
    try {
      const consent = await productAnalyticsService.setConsent(next);
      setAnalyticsEnabled(consent.enabled);
      productAnalyticsTracker.invalidateConsent(consent.enabled);
      setSuccess(
        next
          ? 'Product analytics enabled. We collect allowlisted adoption events only — never prompts, transcripts, or screenshots.'
          : 'Product analytics disabled. Future collection has stopped. Previously collected events are removed only if you delete your account.',
      );
    } catch (err) {
      setError(toUserFacingApiMessage(err));
    } finally {
      setAnalyticsPending(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading preferences…" />;
  }

  return (
    <Stack gap="md">
      <PageHeader
        icon={SlidersHorizontal}
        eyebrow="Your account"
        title="Preferences"
        subtitle="Personalization and product analytics stay off by default. Turning them off does not delete saved data — use Privacy & data to export or delete account data."
      />
      <p className="text-sm">
        <Link href={routes.account} className="underline">
          Back to account
        </Link>
        {' · '}
        <Link href={routes.accountPrivacy} className="underline">
          Privacy &amp; data
        </Link>
      </p>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {success ? <Banner tone="success">{success}</Banner> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">AI personalization</CardTitle>
          <CardDescription>
            When enabled, your saved professional profile may inform AI answers. Resume contents are
            never sent merely because this page is open. Saving resume-derived facts does not
            automatically authorize AI use — that remains a separate consent.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>
            Status: <strong>{enabled ? 'On' : 'Off'}</strong>
            {!hasProfile && !enabled
              ? ' (no professional profile saved yet — enabling will create preference storage).'
              : null}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={pending || enabled} onClick={() => void onToggle(true)}>
              Enable personalization
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={pending || !enabled}
              onClick={() => void onToggle(false)}
            >
              Disable personalization
            </Button>
            <Button variant="outline" asChild>
              <Link href={routes.accountProfessionalProfile}>Edit professional profile</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Product analytics</CardTitle>
          <CardDescription>
            Optional, first-party product analytics help us understand feature adoption and
            onboarding — not AI metering, crash reports, or marketing. Collection is off by default.
            We never store prompts, transcripts, screenshots, resumes, or free-text content in
            analytics. Disabling stops future collection; it does not delete past events (use
            account deletion for that).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>
            Status: <strong>{analyticsEnabled ? 'On' : 'Off (default)'}</strong>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={analyticsPending || analyticsEnabled}
              onClick={() => void onToggleAnalytics(true)}
            >
              Enable product analytics
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={analyticsPending || !analyticsEnabled}
              onClick={() => void onToggleAnalytics(false)}
            >
              Disable product analytics
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Resume import</CardTitle>
          <CardDescription>
            Full resume import and review flows are available in the desktop application. This web
            portal does not duplicate that workflow or store resume files in preferences.
          </CardDescription>
        </CardHeader>
      </Card>
    </Stack>
  );
}
