'use client';

import { Lock } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Stack,
} from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { StatusLabel } from '../../../components/layout/status-label';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { accountService } from '../services/account-service';
import {
  privacyService,
  type PrivacyDeletionStatus,
  type PrivacyExportStatus,
  type PrivacyOverview,
} from '../services/privacy-service';

function exportTone(status: string | undefined): 'ok' | 'warn' | 'danger' | 'neutral' {
  if (status === 'ready') return 'ok';
  if (status === 'failed' || status === 'expired') return 'danger';
  if (status === 'processing' || status === 'requested') return 'warn';
  return 'neutral';
}

export function AccountPrivacyPanel() {
  const [overview, setOverview] = useState<PrivacyOverview | null>(null);
  const [exportStatus, setExportStatus] = useState<PrivacyExportStatus | null>(null);
  const [deletionStatus, setDeletionStatus] = useState<PrivacyDeletionStatus | null>(null);
  const [email, setEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [loading, setLoading] = useState(true);
  const [exportPending, setExportPending] = useState(false);
  const [deletionPending, setDeletionPending] = useState(false);
  const [downloadPending, setDownloadPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [profile, ov, exp, del] = await Promise.all([
        accountService.getProfile(signal),
        privacyService.getOverview(signal),
        privacyService.getExportStatus(signal),
        privacyService.getDeletionStatus(signal),
      ]);
      setEmail(profile.email);
      setOverview(ov);
      setExportStatus(exp);
      setDeletionStatus(del);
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

  useEffect(() => {
    if (!exportStatus || exportStatus.status === 'ready' || exportStatus.status === 'failed') {
      return;
    }
    const timer = window.setInterval(() => {
      void privacyService
        .getExportStatus()
        .then(setExportStatus)
        .catch(() => undefined);
    }, 2_500);
    return () => window.clearInterval(timer);
  }, [exportStatus]);

  async function onRequestExport() {
    setExportPending(true);
    setError(null);
    setSuccess(null);
    try {
      const status = await privacyService.requestExport();
      setExportStatus(status);
      setSuccess(
        status.status === 'ready'
          ? 'Export is ready to download.'
          : 'Export requested. Generation runs in the background — this page will update when ready.',
      );
    } catch (err) {
      setError(toUserFacingApiMessage(err));
    } finally {
      setExportPending(false);
    }
  }

  async function onDownload() {
    if (!exportStatus?.downloadAvailable) {
      return;
    }
    setDownloadPending(true);
    setError(null);
    try {
      const blob = await privacyService.downloadExport(exportStatus.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `account-export-${exportStatus.id}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(toUserFacingApiMessage(err));
    } finally {
      setDownloadPending(false);
    }
  }

  async function onRequestDeletion() {
    if (confirmPhrase !== 'DELETE' || confirmEmail.trim().toLowerCase() !== email.toLowerCase()) {
      setError('Type your account email and the word DELETE to confirm.');
      return;
    }
    setDeletionPending(true);
    setError(null);
    setSuccess(null);
    try {
      const status = await privacyService.requestDeletion({
        emailConfirmation: confirmEmail.trim(),
        confirmPhrase: 'DELETE',
      });
      setDeletionStatus(status);
      setSuccess(
        'Deletion started. Your account is frozen and sessions are revoked. Purge continues in the background.',
      );
    } catch (err) {
      setError(toUserFacingApiMessage(err));
    } finally {
      setDeletionPending(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading privacy controls…" />;
  }

  return (
    <Stack gap="md">
      <PageHeader
        icon={Lock}
        eyebrow="Your account"
        title="Privacy & data"
        subtitle="Export your application data or delete your account. Personalization consent is separate from deletion."
      />
      <p className="text-sm">
        <Link href={routes.account} className="underline">
          Back to account
        </Link>
        {' · '}
        <Link href={routes.accountPreferences} className="underline">
          Personalization preferences
        </Link>
      </p>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {success ? <Banner tone="success">{success}</Banner> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">What we store</CardTitle>
          <CardDescription>
            Categories reflect application-controlled storage. Turning personalization off does not
            delete saved profile facts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {(overview?.categories ?? []).slice(0, 12).map((category) => (
            <div key={category.id} className="border-b border-border pb-2 last:border-0">
              <p className="font-medium">{category.description}</p>
              <p className="text-muted-foreground">
                Export: {category.export} · Deletion: {category.deletion}
              </p>
            </div>
          ))}
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            {(overview?.limitations ?? []).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Export your data</CardTitle>
          <CardDescription>
            Generates a versioned JSON snapshot of supported account data. Secrets and other users’
            data are never included. Ready exports expire after 24 hours.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {exportStatus ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <StatusLabel tone={exportTone(exportStatus.status)}>
                {exportStatus.status}
              </StatusLabel>
              <span className="text-muted-foreground">
                Requested {new Date(exportStatus.createdAt).toLocaleString()}
              </span>
              {exportStatus.expiresAt ? (
                <span className="text-muted-foreground">
                  Expires {new Date(exportStatus.expiresAt).toLocaleString()}
                </span>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No active export request.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => void onRequestExport()}
              disabled={exportPending || deletionPending}
            >
              {exportPending ? 'Requesting…' : 'Request export'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void onDownload()}
              disabled={!exportStatus?.downloadAvailable || downloadPending}
            >
              {downloadPending ? 'Downloading…' : 'Download JSON'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Delete account</CardTitle>
          <CardDescription>
            This permanently deletes or anonymizes account-linked application data according to the
            category policies above. It is not the same as deactivating an account or turning off
            personalization. Admin audit records may be retained for security accountability.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {deletionStatus ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <StatusLabel
                tone={
                  deletionStatus.status === 'completed'
                    ? 'ok'
                    : deletionStatus.status === 'failed'
                      ? 'danger'
                      : 'warn'
                }
              >
                {deletionStatus.status}
              </StatusLabel>
              <span className="text-muted-foreground">phase: {deletionStatus.phase}</span>
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="privacy-delete-email">
                Confirm email ({email || 'your account'})
              </Label>
              <Input
                id="privacy-delete-email"
                type="email"
                autoComplete="off"
                value={confirmEmail}
                onChange={(event) => setConfirmEmail(event.target.value)}
                disabled={deletionPending}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="privacy-delete-phrase">Type DELETE</Label>
              <Input
                id="privacy-delete-phrase"
                autoComplete="off"
                value={confirmPhrase}
                onChange={(event) => setConfirmPhrase(event.target.value)}
                disabled={deletionPending}
              />
            </div>
          </div>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void onRequestDeletion()}
            disabled={
              deletionPending || Boolean(deletionStatus && deletionStatus.status !== 'failed')
            }
          >
            {deletionPending ? 'Deleting…' : 'Delete my account'}
          </Button>
        </CardContent>
      </Card>
    </Stack>
  );
}
