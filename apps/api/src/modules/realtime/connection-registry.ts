import { randomUUID } from 'node:crypto';

import type { WebSocket } from 'ws';

import type { RealtimeConfig } from '@project/config';

export type RegisteredConnectionState = 'connected' | 'closing' | 'closed';

export interface RegisteredRealtimeConnection {
  readonly connectionId: string;
  readonly userId: string;
  readonly sessionId: string;
  readonly socket: WebSocket;
  readonly connectedAt: Date;
  state: RegisteredConnectionState;
  lastActivityAt: Date;
  protocolViolations: number;
  messageTimestamps: number[];
  heartbeatTimer: NodeJS.Timeout | null;
  sessionRecheckTimer: NodeJS.Timeout | null;
  cleanedUp: boolean;
}

export class RealtimeConnectionRegistry {
  private readonly byId = new Map<string, RegisteredRealtimeConnection>();
  private readonly byUser = new Map<string, Set<string>>();

  constructor(private readonly config: RealtimeConfig) {}

  get size(): number {
    return this.byId.size;
  }

  get(connectionId: string): RegisteredRealtimeConnection | undefined {
    return this.byId.get(connectionId);
  }

  countForUser(userId: string): number {
    return this.byUser.get(userId)?.size ?? 0;
  }

  canAccept(userId: string): { ok: true } | { ok: false; reason: 'USER_LIMIT' | 'GLOBAL_LIMIT' } {
    if (this.byId.size >= this.config.maxGlobalConnections) {
      return { ok: false, reason: 'GLOBAL_LIMIT' };
    }
    if (this.countForUser(userId) >= this.config.maxConnectionsPerUser) {
      return { ok: false, reason: 'USER_LIMIT' };
    }
    return { ok: true };
  }

  register(input: {
    userId: string;
    sessionId: string;
    socket: WebSocket;
  }): RegisteredRealtimeConnection {
    const connectionId = randomUUID();
    const now = new Date();
    const entry: RegisteredRealtimeConnection = {
      connectionId,
      userId: input.userId,
      sessionId: input.sessionId,
      socket: input.socket,
      connectedAt: now,
      state: 'connected',
      lastActivityAt: now,
      protocolViolations: 0,
      messageTimestamps: [],
      heartbeatTimer: null,
      sessionRecheckTimer: null,
      cleanedUp: false,
    };
    this.byId.set(connectionId, entry);
    const userSet = this.byUser.get(input.userId) ?? new Set<string>();
    userSet.add(connectionId);
    this.byUser.set(input.userId, userSet);
    return entry;
  }

  touch(connectionId: string, at = new Date()): void {
    const entry = this.byId.get(connectionId);
    if (entry) {
      entry.lastActivityAt = at;
    }
  }

  recordMessage(connectionId: string, nowMs = Date.now()): boolean {
    const entry = this.byId.get(connectionId);
    if (!entry) {
      return false;
    }
    const windowStart = nowMs - this.config.messageRateWindowMs;
    entry.messageTimestamps = entry.messageTimestamps.filter((ts) => ts >= windowStart);
    if (entry.messageTimestamps.length >= this.config.maxMessagesPerWindow) {
      return false;
    }
    entry.messageTimestamps.push(nowMs);
    entry.lastActivityAt = new Date(nowMs);
    return true;
  }

  incrementProtocolViolation(connectionId: string): number {
    const entry = this.byId.get(connectionId);
    if (!entry) {
      return Number.POSITIVE_INFINITY;
    }
    entry.protocolViolations += 1;
    return entry.protocolViolations;
  }

  markClosing(connectionId: string): void {
    const entry = this.byId.get(connectionId);
    if (entry && entry.state === 'connected') {
      entry.state = 'closing';
    }
  }

  /**
   * Idempotent cleanup of timers and registry membership.
   * Returns false when already cleaned up.
   */
  cleanup(connectionId: string): boolean {
    const entry = this.byId.get(connectionId);
    if (!entry || entry.cleanedUp) {
      return false;
    }
    entry.cleanedUp = true;
    entry.state = 'closed';
    if (entry.heartbeatTimer) {
      clearInterval(entry.heartbeatTimer);
      entry.heartbeatTimer = null;
    }
    if (entry.sessionRecheckTimer) {
      clearInterval(entry.sessionRecheckTimer);
      entry.sessionRecheckTimer = null;
    }
    this.byId.delete(connectionId);
    const userSet = this.byUser.get(entry.userId);
    if (userSet) {
      userSet.delete(connectionId);
      if (userSet.size === 0) {
        this.byUser.delete(entry.userId);
      }
    }
    return true;
  }

  listStale(now = new Date()): RegisteredRealtimeConnection[] {
    const cutoff = now.getTime() - this.config.heartbeatTimeoutMs;
    return [...this.byId.values()].filter(
      (entry) => entry.state === 'connected' && entry.lastActivityAt.getTime() < cutoff,
    );
  }

  listAll(): RegisteredRealtimeConnection[] {
    return [...this.byId.values()];
  }

  clearAll(): RegisteredRealtimeConnection[] {
    const all = this.listAll();
    for (const entry of all) {
      this.cleanup(entry.connectionId);
    }
    return all;
  }
}
