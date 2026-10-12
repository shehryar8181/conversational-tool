/**
 * Lightweight queue telemetry hooks (M51).
 * Metadata contracts only — never job payloads.
 */

import { getSharedMetrics } from './metrics.js';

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
  try {
    const metrics = getSharedMetrics();
    const jobType = event.jobName.slice(0, 64).replace(/[^a-zA-Z0-9._-]/g, '_');
    metrics.incrementCounter('queue.jobs', {
      job: jobType,
      outcome: event.finalState,
    });
    if (typeof event.durationMs === 'number') {
      metrics.observeDurationMs('queue.job.duration_ms', event.durationMs, {
        job: jobType,
      });
    }
  } catch {
    // Metrics must never break job processing.
  }

  for (const hook of hooks) {
    try {
      hook(event);
    } catch {
      // Telemetry must never break job processing.
    }
  }
}
