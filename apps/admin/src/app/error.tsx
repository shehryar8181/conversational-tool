'use client';

import { Button, Card, CardContent, CardHeader, CardTitle, Stack } from '@project/ui';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="public-shell">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl tracking-tight">Something went wrong</CardTitle>
        </CardHeader>
        <CardContent>
          <Stack gap="md">
            <p className="text-sm text-muted-foreground">
              An unexpected error occurred. Please try again.
            </p>
            <Button type="button" onClick={reset}>
              Try again
            </Button>
            {error.digest ? (
              <p className="text-xs text-muted-foreground">Reference: {error.digest}</p>
            ) : null}
          </Stack>
        </CardContent>
      </Card>
    </main>
  );
}
