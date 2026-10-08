/**
 * Placeholder realtime event/message contracts.
 * No WebSocket implementation in M1.
 */

export type RealtimeEventType = 'session.started' | 'session.ended' | 'heartbeat';

export interface RealtimeEvent<TPayload = unknown> {
  type: RealtimeEventType;
  occurredAt: string;
  payload: TPayload;
}

export interface HeartbeatPayload {
  clientId: string;
}
