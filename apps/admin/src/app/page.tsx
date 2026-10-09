import Link from 'next/link';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
} from '@project/ui';

import { routes } from '../lib/routes/routes';

export default function AdminEntryPage() {
  return (
    <main className="public-shell">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl tracking-tight">Internal administration</CardTitle>
          <CardDescription>
            Restricted to authorized platform operators. Customer accounts without an administrative
            grant cannot enter this application.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Stack gap="md" className="flex-row flex-wrap">
            <Button asChild>
              <Link href={routes.login}>Sign in</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={routes.admin}>Open admin</Link>
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </main>
  );
}
