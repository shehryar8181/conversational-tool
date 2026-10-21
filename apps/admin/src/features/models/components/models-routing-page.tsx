'use client';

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
} from '@project/ui';

import { Cpu } from 'lucide-react';

import { Banner } from '../../../components/feedback/banner';
import { PageHeader } from '../../../components/layout/page-header';
import { LoadingState } from '../../../components/feedback/loading-state';
import { ApiClientError, toUserFacingApiMessage } from '../../../lib/api/api-error';
import {
  listModels,
  listRoutingPolicies,
  publishRoutingPolicy,
  restoreRoutingDefault,
  type ModelCatalogEntry,
  type RoutingPolicySummary,
} from '../services/model-admin-service';

export function ModelsRoutingPage() {
  const [models, setModels] = useState<readonly ModelCatalogEntry[] | null>(null);
  const [policies, setPolicies] = useState<readonly RoutingPolicySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingOperation, setPendingOperation] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        primaryModelId: string;
        fallbackModelIds: string;
        allowFallback: boolean;
      }
    >
  >({});

  const reload = useCallback(async (signal?: AbortSignal) => {
    const [catalog, routing] = await Promise.all([listModels(signal), listRoutingPolicies(signal)]);
    setModels(catalog.models);
    setPolicies(routing);
    setDrafts(
      Object.fromEntries(
        routing.map((policy) => [
          policy.operation,
          {
            primaryModelId: policy.primaryModelId,
            fallbackModelIds: policy.fallbackModelIds.join(', '),
            allowFallback: policy.allowFallback,
          },
        ]),
      ),
    );
  }, []);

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
          err instanceof ApiClientError
            ? toUserFacingApiMessage(err)
            : 'Unable to load model routing configuration.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();
    return () => controller.abort();
  }, [reload]);

  async function onPublish(policy: RoutingPolicySummary) {
    const draft = drafts[policy.operation];
    if (!draft) {
      return;
    }
    setPendingOperation(policy.operation);
    setMessage(null);
    setError(null);
    try {
      const fallbackModelIds = draft.fallbackModelIds
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
      await publishRoutingPolicy(policy.operation, {
        primaryModelId: draft.primaryModelId,
        fallbackModelIds,
        allowFallback: draft.allowFallback,
        expectedRevision: policy.revision ?? 0,
      });
      await reload();
      setMessage(`Published routing override for ${policy.operation}.`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? toUserFacingApiMessage(err)
          : 'Unable to publish routing policy.',
      );
    } finally {
      setPendingOperation(null);
    }
  }

  async function onRestore(policy: RoutingPolicySummary) {
    setPendingOperation(policy.operation);
    setMessage(null);
    setError(null);
    try {
      await restoreRoutingDefault(policy.operation);
      await reload();
      setMessage(`Restored source default for ${policy.operation}.`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? toUserFacingApiMessage(err)
          : 'Unable to restore routing default.',
      );
    } finally {
      setPendingOperation(null);
    }
  }

  if (loading) {
    return <LoadingState label="Loading model routing…" />;
  }
  if (!models || !policies) {
    return <Banner tone="error">{error ?? 'Unable to load model routing configuration.'}</Banner>;
  }

  const textModels = models.filter((model) => model.adapterKind === 'text');
  const transcriptionModels = models.filter(
    (model) => model.adapterKind === 'realtime_transcription',
  );

  return (
    <Stack gap="md">
      <PageHeader
        icon={Cpu}
        eyebrow="AI configuration"
        title="AI models & routing"
        description="Approved catalog only. Overrides never bypass quotas, entitlements, or feature flags."
      />

      {error ? <Banner tone="error">{error}</Banner> : null}
      {message ? <Banner tone="success">{message}</Banner> : null}

      <section aria-label="Approved models">
        <h2 className="mb-2 text-lg font-medium text-foreground">Approved catalog</h2>
        <ul className="m-0 grid list-none gap-3 p-0">
          {models.map((model) => (
            <li key={model.id}>
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base">{model.name}</CardTitle>
                    <Badge variant="secondary">{model.providerId}</Badge>
                    <Badge variant="outline">{model.availability}</Badge>
                  </div>
                  <CardDescription>{model.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-1 text-sm text-muted-foreground">
                  <p className="font-mono text-xs">{model.id}</p>
                  <p>
                    Provider model:{' '}
                    <span className="font-mono text-xs">{model.providerFacingId}</span>
                  </p>
                  <p>
                    Caps:{' '}
                    {[
                      model.capabilities.textGeneration ? 'text' : null,
                      model.capabilities.streaming ? 'stream' : null,
                      model.capabilities.structuredOutput ? 'json' : null,
                      model.capabilities.imageInput ? 'vision' : null,
                      model.capabilities.realtimeTranscription ? 'realtime' : null,
                    ]
                      .filter(Boolean)
                      .join(', ') || 'none'}
                  </p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Routing policies">
        <h2 className="mb-2 text-lg font-medium text-foreground">Routing policies</h2>
        <ul className="m-0 grid list-none gap-3 p-0">
          {policies.map((policy) => {
            const draft = drafts[policy.operation];
            const options =
              policy.operation === 'realtime_transcription' ? transcriptionModels : textModels;
            return (
              <li key={policy.operation}>
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base font-mono text-sm">
                        {policy.operation}
                      </CardTitle>
                      <Badge variant={policy.source === 'override' ? 'default' : 'outline'}>
                        {policy.source === 'override' ? `override r${policy.revision}` : 'default'}
                      </Badge>
                    </div>
                    <CardDescription>
                      Default primary: {policy.defaultPrimaryModelId}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <label className="flex flex-col gap-1 text-sm">
                      <span>Primary model</span>
                      <select
                        className="rounded-md border border-border bg-background px-3 py-2"
                        value={draft?.primaryModelId ?? policy.primaryModelId}
                        onChange={(event) =>
                          setDrafts((current) => ({
                            ...current,
                            [policy.operation]: {
                              primaryModelId: event.target.value,
                              fallbackModelIds: draft?.fallbackModelIds ?? '',
                              allowFallback: draft?.allowFallback ?? policy.allowFallback,
                            },
                          }))
                        }
                      >
                        {options.map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.id} ({model.providerFacingId})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-sm">
                      <span>Fallback model ids (comma-separated, approved ids only)</span>
                      <input
                        className="rounded-md border border-border bg-background px-3 py-2 font-mono text-xs"
                        value={draft?.fallbackModelIds ?? ''}
                        onChange={(event) =>
                          setDrafts((current) => ({
                            ...current,
                            [policy.operation]: {
                              primaryModelId: draft?.primaryModelId ?? policy.primaryModelId,
                              fallbackModelIds: event.target.value,
                              allowFallback: draft?.allowFallback ?? policy.allowFallback,
                            },
                          }))
                        }
                      />
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={draft?.allowFallback ?? policy.allowFallback}
                        onChange={(event) =>
                          setDrafts((current) => ({
                            ...current,
                            [policy.operation]: {
                              primaryModelId: draft?.primaryModelId ?? policy.primaryModelId,
                              fallbackModelIds: draft?.fallbackModelIds ?? '',
                              allowFallback: event.target.checked,
                            },
                          }))
                        }
                      />
                      Allow fallback
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        disabled={pendingOperation === policy.operation}
                        onClick={() => void onPublish(policy)}
                      >
                        {pendingOperation === policy.operation ? 'Saving…' : 'Publish override'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={
                          pendingOperation === policy.operation || policy.source === 'default'
                        }
                        onClick={() => void onRestore(policy)}
                      >
                        Restore default
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      </section>
    </Stack>
  );
}
