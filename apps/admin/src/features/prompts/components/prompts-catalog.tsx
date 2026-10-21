'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
} from '@project/ui';

import { MessageSquareCode } from 'lucide-react';

import { Banner } from '../../../components/feedback/banner';
import { PageHeader } from '../../../components/layout/page-header';
import { LoadingState } from '../../../components/feedback/loading-state';
import { ApiClientError, toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { listPrompts, type PromptCatalogEntry } from '../services/prompt-admin-service';

export function PromptsCatalog() {
  const [prompts, setPrompts] = useState<readonly PromptCatalogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const data = await listPrompts(controller.signal);
        setPrompts(data);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        setError(
          err instanceof ApiClientError
            ? toUserFacingApiMessage(err)
            : 'Unable to load prompt catalog.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();
    return () => controller.abort();
  }, []);

  if (loading) {
    return <LoadingState label="Loading prompts…" />;
  }
  if (error || !prompts) {
    return <Banner tone="error">{error ?? 'Unable to load prompt catalog.'}</Banner>;
  }

  return (
    <Stack gap="md">
      <PageHeader
        icon={MessageSquareCode}
        eyebrow="AI configuration"
        title="AI prompts"
        description="Manage versioned system instructions. Feature flags, entitlements, and quotas remain separate."
      />
      <ul className="m-0 grid list-none gap-3 p-0">
        {prompts.map((prompt) => (
          <li key={prompt.key}>
            <Link href={routes.promptDetail(prompt.key)} className="no-underline">
              <Card className="transition-colors hover:bg-accent/40">
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base">{prompt.name}</CardTitle>
                    <Badge variant="secondary">{prompt.category}</Badge>
                    <Badge variant={prompt.source === 'override' ? 'default' : 'outline'}>
                      {prompt.source === 'override'
                        ? `override v${prompt.versionLabel}`
                        : 'default'}
                    </Badge>
                  </div>
                  <CardDescription>{prompt.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="font-mono text-xs text-muted-foreground">{prompt.key}</p>
                </CardContent>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </Stack>
  );
}
