import type { WorkerReadinessState } from '@project/queue';

export type { WorkerReadinessState };

export function describeWorkerReadiness(state: WorkerReadinessState): string {
  switch (state) {
    case 'STARTING':
      return 'Worker is starting';
    case 'READY':
      return 'Worker is ready to process jobs';
    case 'DRAINING':
      return 'Worker is draining in-flight jobs';
    case 'STOPPED':
      return 'Worker is stopped';
    case 'ERROR':
      return 'Worker entered an error state';
    default:
      return 'Unknown worker state';
  }
}
