import { Badge, EmptyState, Stack } from '@project/ui';

export function AssistantEmptyState() {
  return (
    <EmptyState
      title="Assistant ready for future milestones"
      description="This compact overlay is the desktop foundation. Authentication, audio capture, transcription, and AI answers are not available yet."
      action={
        <Stack gap="sm" className="items-center">
          <div className="flex flex-wrap justify-center gap-2">
            <Badge variant="secondary">Not listening</Badge>
            <Badge variant="outline">No session</Badge>
          </div>
          <p className="max-w-sm text-xs text-muted-foreground">
            Later milestones will add sign-in, device binding, realtime assistance, and capture
            controls. Those capabilities are intentionally absent here.
          </p>
        </Stack>
      }
    />
  );
}
