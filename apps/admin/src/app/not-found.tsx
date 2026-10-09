import Link from 'next/link';

import { Button, Card, CardContent, CardHeader, CardTitle, Stack } from '@project/ui';

import { routes } from '../lib/routes/routes';

export default function NotFound() {
  return (
    <main className="public-shell">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl tracking-tight">Page not found</CardTitle>
        </CardHeader>
        <CardContent>
          <Stack gap="md">
            <p className="text-sm text-muted-foreground">
              That administration route does not exist.
            </p>
            <Button variant="outline" asChild>
              <Link href={routes.home}>Return home</Link>
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </main>
  );
}
