'use client';

import { RotateCcw, TriangleAlert } from 'lucide-react';

import { Button } from '@project/ui';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="cue-canvas public-shell">
      <div className="cue-aurora" aria-hidden="true">
        <span />
      </div>
      <div className="cue-surface cue-rise p-8 text-center">
        <span className="cue-icon-tile mx-auto" aria-hidden="true">
          <TriangleAlert />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-[-0.03em]">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          An unexpected error occurred. Please try again.
        </p>
        <Button type="button" className="mt-6" onClick={reset}>
          <RotateCcw aria-hidden="true" />
          Try again
        </Button>
      </div>
    </div>
  );
}
