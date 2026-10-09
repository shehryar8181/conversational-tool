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

import type { DesktopTranscriptionSnapshot } from '../../../../shared/types/transcription-types.js';

export interface LiveTranscriptionPanelProps {
  readonly realtimeSnapshot: RealtimeClientSnapshot;
  readonly transcription: DesktopTranscriptionSnapshot;
  readonly statusLabel: string;
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly onClear: () => void;
}

export function LiveTranscriptionPanel({
  realtimeSnapshot,
  transcription,
  statusLabel,
  onStart,
  onStop,
  onClear,
}: LiveTranscriptionPanelProps) {
  const transportReady = realtimeSnapshot.phase === 'connected';
  const busy =
    transcription.recording ||
    transcription.streamPhase === 'starting' ||
    transcription.streamPhase === 'ready' ||
    transcription.capturePhase === 'requesting-permission' ||
    transcription.capturePhase === 'starting' ||
    transcription.capturePhase === 'stopping';

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-lg tracking-tight">Live transcription</CardTitle>
        <CardDescription>
          Microphone audio is streamed to the configured transcription service while you listen.
          This app does not persist raw audio. Provider data handling follows the provider&apos;s
          current policies. Captures microphone input only — not system or remote meeting audio.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Stack gap="md">
          <div className="flex flex-wrap items-center gap-2" role="status" aria-live="polite">
            <Badge variant={transcription.recording ? 'default' : 'outline'}>
              {transcription.recording ? 'Microphone active' : 'Microphone idle'}
            </Badge>
            <Badge variant="secondary">{statusLabel}</Badge>
            {!transportReady ? (
              <Badge variant="outline">Realtime {realtimeSnapshot.phase}</Badge>
            ) : null}
          </div>

          <p className="text-xs text-muted-foreground">
            Start listening only after you understand that speech is sent for live transcription.
            Stop remains available at all times while recording.
          </p>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={onStart}
              disabled={!transportReady || busy}
              aria-label="Start listening"
            >
              Start listening
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onStop}
              disabled={!busy && transcription.streamPhase === 'idle'}
              aria-label="Stop listening"
            >
              Stop listening
            </Button>
            <Button type="button" variant="ghost" onClick={onClear} aria-label="Clear transcript">
              Clear transcript
            </Button>
          </div>

          {transcription.errorMessage ? (
            <p className="text-sm text-destructive" role="alert">
              {transcription.errorMessage}
            </p>
          ) : null}

          <div
            className="max-h-48 min-h-24 overflow-auto rounded-lg border border-border bg-muted/20 px-3 py-2"
            aria-label="Live transcript"
          >
            {transcription.segments.length === 0 && !transcription.partialText ? (
              <p className="text-sm text-muted-foreground">
                Transcript will appear here after you start listening and speak.
              </p>
            ) : (
              <ul className="space-y-2 text-sm text-foreground">
                {transcription.segments.map((segment) => (
                  <li key={segment.segmentId}>
                    <span>{segment.text}</span>
                    {segment.language ? (
                      <span className="ml-2 text-xs text-muted-foreground">
                        ({segment.language})
                      </span>
                    ) : null}
                  </li>
                ))}
                {transcription.partialText ? (
                  <li className="italic text-muted-foreground" aria-label="Partial transcript">
                    {transcription.partialText}
                  </li>
                ) : null}
              </ul>
            )}
          </div>
        </Stack>
      </CardContent>
    </Card>
  );
}
