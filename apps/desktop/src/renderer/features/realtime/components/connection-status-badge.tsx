import { Badge } from '@project/ui';
import type { RealtimeClientSnapshot } from '@project/realtime/browser';

export interface ConnectionStatusBadgeProps {
  readonly snapshot: RealtimeClientSnapshot;
}

function labelFor(snapshot: RealtimeClientSnapshot): string {
  switch (snapshot.phase) {
    case 'idle':
      return 'Realtime idle';
    case 'connecting':
      return 'Connecting';
    case 'connected':
      return 'Connected';
    case 'reconnecting':
      return 'Reconnecting';
    case 'disconnected':
      return 'Disconnected';
    case 'error':
      return 'Connection error';
    default: {
      const _exhaustive: never = snapshot.phase;
      return _exhaustive;
    }
  }
}

function variantFor(
  phase: RealtimeClientSnapshot['phase'],
): 'default' | 'secondary' | 'outline' | 'destructive' {
  switch (phase) {
    case 'connected':
      return 'secondary';
    case 'error':
      return 'destructive';
    case 'connecting':
    case 'reconnecting':
      return 'outline';
    default:
      return 'outline';
  }
}

export function ConnectionStatusBadge({ snapshot }: ConnectionStatusBadgeProps) {
  const label = labelFor(snapshot);
  return (
    <Badge
      variant={variantFor(snapshot.phase)}
      aria-label={`Realtime status: ${label}`}
      title={snapshot.errorMessage ?? label}
    >
      {label}
    </Badge>
  );
}
