'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Stack } from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { professionalProfileService } from '../services/professional-profile-service';

export function AccountPreferencesPanel() {
  const [enabled, setEnabled] = useState(false);
  const [hasProfile, setHasProfile] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const result = await professionalProfileService.get(signal);
      setHasProfile(result.profile !== null);
      setEnabled(result.personalizationEnabled);
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      setError(toUserFacingApiMessage(err));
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

  if (loading) {
    return <LoadingState label="Loading preferences…" />;
  }

  return (
    <Stack gap="md">
      <PageHeader
        title="Preferences"
        subtitle="Personalization stays off by default. Turning it off does not delete saved profile facts — use Privacy & data to export or delete account data."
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
            Status:{' '}
            <strong>{enabled ? 'On' : 'Off'}</strong>
            {!hasProfile && !enabled
              ? ' (no professional profile saved yet — enabling will create preference storage).'
              : null}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={pending || enabled}
              onClick={() => void onToggle(true)}
            >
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
