/**
 * Await in-flight audio IPC sends before notifying the server to stop/finalize.
 * Settles both fulfilled and rejected sends so stop is never blocked by a single failure.
 */
export async function drainPendingSends(pending: readonly Promise<unknown>[]): Promise<void> {
  if (pending.length === 0) {
    return;
  }
  await Promise.allSettled(pending);
}
