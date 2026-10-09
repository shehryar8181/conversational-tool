'use client';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
} from '@project/ui';

import { LoadingState } from '../../../components/feedback/loading-state';
import { useSession } from '../../../lib/auth/auth-client';
import { routes } from '../../../lib/routes/routes';

export function HomeEntry() {
  const { data, isPending } = useSession();

  if (isPending) {
    return <LoadingState label="Checking session…" />;
  }

  const signedIn = Boolean(data?.session);

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-2xl tracking-tight">Conversational Tool</CardTitle>
        <CardDescription>
          Customer account portal. Sign in to manage your profile, workspace, devices, and sessions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Stack gap="md" className="flex-row flex-wrap">
          {signedIn ? (
            <Button asChild>
              <a href={routes.app}>Open application</a>
            </Button>
          ) : (
            <>
              <Button asChild>
                <a href={routes.login}>Sign in</a>
              </Button>
              <Button variant="outline" asChild>
                <a href={routes.register}>Create account</a>
              </Button>
            </>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
