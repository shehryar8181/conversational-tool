'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
  Textarea,
} from '@project/ui';

import { MessageSquareCode } from 'lucide-react';

import { Banner } from '../../../components/feedback/banner';
import { PageHeader } from '../../../components/layout/page-header';
import { LoadingState } from '../../../components/feedback/loading-state';
import { ApiClientError, toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import {
  getPrompt,
  listPromptVersions,
  previewPrompt,
  publishPromptVersion,
  restorePromptDefault,
  rollbackPromptVersion,
  savePromptDraft,
  type PromptDefinitionDetail,
  type PromptVersionSummary,
} from '../services/prompt-admin-service';

export function PromptEditorPage({ promptKey }: { readonly promptKey: string }) {
  const [detail, setDetail] = useState<PromptDefinitionDetail | null>(null);
  const [versions, setVersions] = useState<readonly PromptVersionSummary[]>([]);
  const [draftContent, setDraftContent] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(
    async (signal?: AbortSignal) => {
      const next = await getPrompt(promptKey, signal);
      const history = await listPromptVersions(promptKey, signal);
      setDetail(next);
      setVersions(history);
      const draft = history.find((version) => version.status === 'draft');
      setDraftContent(draft?.content ?? next.active.content);
      setPreview(null);
    },
    [promptKey],
  );

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        await reload(controller.signal);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        setError(
          err instanceof ApiClientError ? toUserFacingApiMessage(err) : 'Unable to load prompt.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();
    return () => controller.abort();
  }, [reload]);

  async function runAction(action: () => Promise<void>) {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await action();
      await reload();
    } catch (err) {
      setError(err instanceof ApiClientError ? toUserFacingApiMessage(err) : 'The action failed.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading prompt…" />;
  }
  if (error && !detail) {
    return <Banner tone="error">{error}</Banner>;
  }
  if (!detail) {
    return <Banner tone="error">Prompt not found.</Banner>;
  }

  const draft = versions.find((version) => version.status === 'draft');

  return (
    <Stack gap="md">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href={routes.prompts}>Back to catalog</Link>
        </Button>
        <Badge variant="secondary">{detail.category}</Badge>
        <Badge variant={detail.active.source === 'override' ? 'default' : 'outline'}>
          active: {detail.active.versionLabel}
        </Badge>
      </div>
      <PageHeader
        icon={MessageSquareCode}
        eyebrow="Prompt editor"
        title={detail.name}
        description={detail.description}
        meta={<span className="cue-chip font-mono">{detail.key}</span>}
      />
      {message ? <Banner tone="success">{message}</Banner> : null}
      {error ? <Banner tone="error">{error}</Banner> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Variables</CardTitle>
          <CardDescription>
            Only declared placeholders are allowed. Runtime user content is not stored here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {detail.variables.length === 0 ? (
            <p className="text-sm text-muted-foreground">No template variables.</p>
          ) : (
            <ul className="m-0 list-disc space-y-1 pl-5 text-sm">
              {detail.variables.map((variable) => (
                <li key={variable.name}>
                  <code>{`{{${variable.name}}}`}</code> — {variable.description}
                  {variable.required ? ' (required)' : ''}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Draft editor</CardTitle>
          <CardDescription>
            Editing creates or updates a draft. Publishing is explicit and validates first.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Textarea
            value={draftContent}
            onChange={(event) => setDraftContent(event.target.value)}
            rows={16}
            className="font-mono text-xs"
            aria-label="Prompt draft content"
            disabled={!detail.adminEditable || busy}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={!detail.adminEditable || busy}
              onClick={() =>
                void runAction(async () => {
                  await savePromptDraft(promptKey, draftContent);
                  setMessage('Draft saved.');
                })
              }
            >
              Save draft
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  const result = await previewPrompt(promptKey, draftContent);
                  setPreview(result.rendered);
                  setMessage('Preview rendered with synthetic variables.');
                })
              }
            >
              Preview
            </Button>
            <Button
              type="button"
              disabled={!draft || busy}
              onClick={() =>
                void runAction(async () => {
                  if (!draft) {
                    return;
                  }
                  await publishPromptVersion(draft.id);
                  setMessage(`Published version ${draft.versionNumber}.`);
                })
              }
            >
              Publish draft
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || detail.active.source === 'default'}
              onClick={() =>
                void runAction(async () => {
                  await restorePromptDefault(promptKey);
                  setMessage('Restored source-controlled default.');
                })
              }
            >
              Restore default
            </Button>
          </div>
          {preview ? (
            <pre className="max-h-64 overflow-auto rounded-md border border-border bg-muted/40 p-3 text-xs whitespace-pre-wrap">
              {preview}
            </pre>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Version history</CardTitle>
          <CardDescription>
            Published versions are immutable. Rollback reactivates one.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {versions.map((version) => (
              <li
                key={version.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">v{version.versionNumber}</span>
                    <Badge variant="outline">{version.status}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    updated {new Date(version.updatedAt).toLocaleString()}
                  </p>
                </div>
                {version.status === 'published' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        await rollbackPromptVersion(version.id);
                        setMessage(`Rolled back to version ${version.versionNumber}.`);
                      })
                    }
                  >
                    Activate
                  </Button>
                ) : null}
              </li>
            ))}
            {versions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No stored versions yet.</p>
            ) : null}
          </ul>
        </CardContent>
      </Card>
    </Stack>
  );
}
