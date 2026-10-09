export const REALTIME_CLIENT_PHASES = [
  'idle',
  'connecting',
  'connected',
  'reconnecting',
  'disconnected',
  'error',
] as const;

export type RealtimeClientPhase = (typeof REALTIME_CLIENT_PHASES)[number];

export interface RealtimeClientSnapshot {
  readonly phase: RealtimeClientPhase;
  readonly connectionId: string | null;
  readonly protocolVersion: number | null;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly lastReadyAt: string | null;
}
