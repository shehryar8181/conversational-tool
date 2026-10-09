'use client';

import { Button, Card, CardContent, CardHeader, CardTitle, Stack } from '@project/ui';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="public-shell">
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
          </Stack>
        </CardContent>
      </Card>
    </div>
  );
}
