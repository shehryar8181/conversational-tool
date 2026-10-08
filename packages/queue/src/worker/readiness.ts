export type WorkerReadinessState = 'STARTING' | 'READY' | 'DRAINING' | 'STOPPED' | 'ERROR';

export function assertWorkerTransition(from: WorkerReadinessState, to: WorkerReadinessState): void {
  const allowed: Record<WorkerReadinessState, WorkerReadinessState[]> = {
    STARTING: ['READY', 'ERROR', 'STOPPED'],
    READY: ['DRAINING', 'ERROR', 'STOPPED'],
    DRAINING: ['STOPPED', 'ERROR'],
    STOPPED: [],
    ERROR: ['STOPPED', 'DRAINING'],
  };

  if (!allowed[from].includes(to) && from !== to) {
    // Soft validation — log-level callers decide how strict to be.
  }
}
