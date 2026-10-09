import type { RealtimeClientSnapshot } from '@project/realtime/browser';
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

import type { DesktopAuthUser } from '../../../../shared/types/auth-types.js';
import { ConnectionStatusBadge } from '../../realtime/components/connection-status-badge.js';

export interface AuthenticatedSessionPanelProps {
  readonly user: DesktopAuthUser;
  readonly signingOut: boolean;
  readonly errorMessage: string | null;
  readonly realtimeSnapshot: RealtimeClientSnapshot;
  readonly onSignOut: () => void;
}

export function AuthenticatedSessionPanel({
  user,
  signingOut,
  errorMessage,
  realtimeSnapshot,
  onSignOut,
}: AuthenticatedSessionPanelProps) {
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-xl tracking-tight">Signed in</CardTitle>
        <CardDescription>
          Your session is confirmed by the central authentication service.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Stack gap="md">
          <div className="rounded-lg border border-border bg-muted/30 px-3 py-3">
            <p className="text-sm font-medium text-foreground">
              {user.displayName?.trim() || 'Account'}
            </p>
            <p className="text-sm text-muted-foreground">{user.email}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge variant={user.emailVerified ? 'secondary' : 'outline'}>
                {user.emailVerified ? 'Email verified' : 'Email unverified'}
              </Badge>
              <Badge variant="outline">Server session</Badge>
              <ConnectionStatusBadge snapshot={realtimeSnapshot} />
            </div>
          </div>

          {errorMessage ? (
            <p className="text-sm text-destructive" role="alert">
              {errorMessage}
            </p>
          ) : null}

          {realtimeSnapshot.phase === 'error' && realtimeSnapshot.errorMessage ? (
            <p className="text-sm text-destructive" role="status">
              {realtimeSnapshot.errorMessage}
            </p>
          ) : null}

          <p className="text-xs text-muted-foreground">
            Realtime transport carries live transcription when you explicitly start listening.
            Suggested answers and AI responses are not available in this milestone.
          </p>

          <Button
            type="button"
            variant="outline"
            disabled={signingOut}
            onClick={onSignOut}
            className="w-full"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}
