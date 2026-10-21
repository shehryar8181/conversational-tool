'use client';

import { TriangleAlert } from 'lucide-react';

import { Button } from '@project/ui';

import { PublicPanel } from '../components/layout/public-panel';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <PublicPanel icon={TriangleAlert} tone="danger" title="Something went wrong">
      <p className="text-center text-sm text-muted-foreground">
        An unexpected error occurred. Please try again.
      </p>
      <Button type="button" onClick={reset}>
        Try again
      </Button>
      {error.digest ? (
        <p className="text-center font-mono text-xs text-muted-foreground">
          Reference: {error.digest}
        </p>
      ) : null}
    </PublicPanel>
  );
}
