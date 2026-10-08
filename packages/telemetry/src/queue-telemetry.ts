/**
 * Lightweight queue telemetry hooks for future observability backends.
 * M4 does not implement Sentry/PostHog — only metadata contracts.
 */

export type QueueJobFinalState = 'completed' | 'failed' | 'stalled';

export interface QueueTelemetryEvent {
  queueName: string;
  jobName: string;
  jobId: string;
  attempt: number;
  durationMs?: number;
  finalState: QueueJobFinalState;
}

export type QueueTelemetryHook = (event: QueueTelemetryEvent) => void;

const hooks: QueueTelemetryHook[] = [];

export function registerQueueTelemetryHook(hook: QueueTelemetryHook): () => void {
  hooks.push(hook);
  return () => {
    const index = hooks.indexOf(hook);
    if (index >= 0) {
      hooks.splice(index, 1);
    }
  };
}

export function emitQueueTelemetry(event: QueueTelemetryEvent): void {
  for (const hook of hooks) {
    try {
      hook(event);
    } catch {
      // Telemetry must never break job processing.
    }
  }
}
