import { randomUUID } from 'node:crypto';

import WebSocket from 'ws';

import {
  REALTIME_PROTOCOL_VERSION,
  createConnectionCloseMessage,
  createConnectionPingMessage,
  deriveRealtimeWebSocketUrl,
  parseServerToClientMessage,
  serializeRealtimeMessage,
  type ClientToServerMessage,
  type RealtimeClientSnapshot,
  type RealtimeErrorCode,
  type ServerToClientMessage,
} from '@project/realtime';

import type { DesktopConfig } from '../config/desktop-config.js';
import { mainLogger } from '../lib/logger.js';
import { getDesktopAuthSession } from '../auth/auth-session.js';

export type RealtimeClientListener = (snapshot: RealtimeClientSnapshot) => void;
export type RealtimeProtocolListener = (message: ServerToClientMessage) => void;

export interface RealtimeClientOptions {
  readonly config: DesktopConfig;
  readonly heartbeatIntervalMs?: number;
  readonly reconnectInitialDelayMs?: number;
  readonly reconnectMaxDelayMs?: number;
  readonly reconnectMaxAttempts?: number;
  readonly healthyResetMs?: number;
  readonly webSocketFactory?: typeof WebSocket;
  readonly readCookieHeader?: () => Promise<string>;
  readonly now?: () => number;
  readonly random?: () => number;
}

const INITIAL_SNAPSHOT: RealtimeClientSnapshot = {
  phase: 'idle',
  connectionId: null,
  protocolVersion: null,
  errorCode: null,
  errorMessage: null,
  lastReadyAt: null,
};

/**
 * Main-process realtime client. Uses the M12 persistent auth cookie jar.
 * Never exposes cookies or tokens to the renderer.
 */
export class DesktopRealtimeClient {
  private snapshot: RealtimeClientSnapshot = INITIAL_SNAPSHOT;
  private socket: WebSocket | null = null;
  private readonly listeners = new Set<RealtimeClientListener>();
  private readonly protocolListeners = new Set<RealtimeProtocolListener>();
  private generation = 0;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private healthyTimer: NodeJS.Timeout | null = null;
  private reconnectAttempt = 0;
  private shouldRun = false;
  private stopped = false;
  private readonly WebSocketImpl: typeof WebSocket;
  private readonly random: () => number;
  private readonly heartbeatIntervalMs: number;
  private readonly reconnectInitialDelayMs: number;
  private readonly reconnectMaxDelayMs: number;
  private readonly reconnectMaxAttempts: number;
  private readonly healthyResetMs: number;

  constructor(private readonly options: RealtimeClientOptions) {
    this.WebSocketImpl = options.webSocketFactory ?? WebSocket;
    this.random = options.random ?? Math.random;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 15_000;
    this.reconnectInitialDelayMs = options.reconnectInitialDelayMs ?? 1_000;
    this.reconnectMaxDelayMs = options.reconnectMaxDelayMs ?? 30_000;
    this.reconnectMaxAttempts = options.reconnectMaxAttempts ?? 12;
    this.healthyResetMs = options.healthyResetMs ?? 30_000;
  }

  getSnapshot(): RealtimeClientSnapshot {
    return this.snapshot;
  }

  subscribe(listener: RealtimeClientListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Subscribe to validated server→client protocol messages (including transcription). */
  subscribeProtocol(listener: RealtimeProtocolListener): () => void {
    this.protocolListeners.add(listener);
    return () => {
      this.protocolListeners.delete(listener);
    };
  }

  /**
   * Send a validated client→server message on the authenticated socket.
   * Returns false when the transport is not connected.
   */
  send(message: ClientToServerMessage): boolean {
    if (
      !this.socket ||
      this.socket.readyState !== WebSocket.OPEN ||
      this.snapshot.phase !== 'connected'
    ) {
      return false;
    }
    try {
      this.socket.send(serializeRealtimeMessage(message));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Begin (or resume) connecting while authenticated.
   * Idempotent when already connecting/connected/reconnecting.
   */
  start(): void {
    if (this.stopped) {
      return;
    }
    this.shouldRun = true;
    if (
      this.snapshot.phase === 'connecting' ||
      this.snapshot.phase === 'connected' ||
      this.snapshot.phase === 'reconnecting'
    ) {
      return;
    }
    void this.connect(false);
  }

  /**
   * Stop reconnecting, close the socket, and return to idle/disconnected.
   */
  stop(reason: 'sign-out' | 'shutdown' | 'session-invalid' | 'manual' = 'manual'): void {
    this.shouldRun = false;
    if (reason === 'shutdown') {
      this.stopped = true;
    }
    this.clearReconnectTimer();
    this.clearHealthyTimer();
    this.clearHeartbeatTimer();
    const generation = ++this.generation;
    this.closeSocket(generation, reason === 'sign-out' || reason === 'session-invalid');
    this.setSnapshot({
      phase: reason === 'shutdown' || reason === 'sign-out' ? 'idle' : 'disconnected',
      connectionId: null,
      protocolVersion: null,
      errorCode: reason === 'session-invalid' ? 'SESSION_INVALID' : null,
      errorMessage:
        reason === 'session-invalid' ? 'The authenticated session is no longer valid.' : null,
      lastReadyAt: null,
    });
  }

  private async connect(isReconnect: boolean): Promise<void> {
    if (!this.shouldRun || this.stopped) {
      return;
    }

    const generation = ++this.generation;
    this.clearReconnectTimer();
    this.closeSocket(generation, false);

    this.setSnapshot({
      ...this.snapshot,
      phase: isReconnect ? 'reconnecting' : 'connecting',
      errorCode: null,
      errorMessage: null,
    });

    let cookieHeader: string;
    try {
      cookieHeader = await this.readAuthCookieHeader();
    } catch {
      this.failTerminal('UNAUTHENTICATED', 'Authentication is required.', generation);
      return;
    }

    if (!cookieHeader) {
      this.failTerminal('UNAUTHENTICATED', 'Authentication is required.', generation);
      return;
    }

    const url = deriveRealtimeWebSocketUrl(this.options.config.apiOrigin);
    if (
      this.options.config.isPackaged &&
      url.startsWith('ws:') &&
      !url.includes('localhost') &&
      !url.includes('127.0.0.1')
    ) {
      this.failTerminal('INTERNAL_ERROR', 'Secure WebSocket transport is required.', generation);
      return;
    }

    let socket: WebSocket;
    try {
      socket = new this.WebSocketImpl(url, {
        headers: {
          Cookie: cookieHeader,
          Origin: this.options.config.authRequestOrigin,
        },
      });
    } catch {
      this.scheduleReconnect(generation);
      return;
    }

    this.socket = socket;

    socket.on('open', () => {
      if (generation !== this.generation) {
        return;
      }
      // Wait for connection.ready before marking connected.
    });

    socket.on('message', (data, isBinary) => {
      if (generation !== this.generation) {
        return;
      }
      if (isBinary) {
        return;
      }
      const text = typeof data === 'string' ? data : data.toString('utf8');
      const parsed = parseServerToClientMessage(text);
      if (!parsed.ok) {
        mainLogger.warn('realtime-client-invalid-message', { code: parsed.code });
        return;
      }

      if (parsed.message.type === 'connection.ready') {
        this.reconnectAttempt = 0;
        this.setSnapshot({
          phase: 'connected',
          connectionId: parsed.message.payload.connectionId,
          protocolVersion: parsed.message.payload.protocolVersion,
          errorCode: null,
          errorMessage: null,
          lastReadyAt: parsed.message.timestamp,
        });
        this.startHeartbeat(generation);
        this.armHealthyReset(generation);
        this.emitProtocol(parsed.message);
        return;
      }

      if (parsed.message.type === 'connection.pong') {
        this.emitProtocol(parsed.message);
        return;
      }

      if (parsed.message.type === 'connection.error') {
        this.emitProtocol(parsed.message);
        if (!parsed.message.payload.recoverable) {
          this.failTerminal(
            parsed.message.payload.code,
            parsed.message.payload.message,
            generation,
          );
        }
        return;
      }

      this.emitProtocol(parsed.message);
    });

    socket.on('close', (code) => {
      if (generation !== this.generation) {
        return;
      }
      this.clearHeartbeatTimer();
      this.clearHealthyTimer();
      this.socket = null;

      if (!this.shouldRun) {
        return;
      }

      if (code === 4401 || code === 4403 || code === 1008) {
        this.failTerminal(
          code === 4403 ? 'FORBIDDEN' : 'UNAUTHENTICATED',
          'The realtime connection was rejected.',
          generation,
        );
        return;
      }

      this.scheduleReconnect(generation);
    });

    socket.on('error', () => {
      if (generation !== this.generation) {
        return;
      }
      // close handler drives reconnect / terminal handling
    });
  }

  private startHeartbeat(generation: number): void {
    this.clearHeartbeatTimer();
    this.heartbeatTimer = setInterval(() => {
      if (
        generation !== this.generation ||
        !this.socket ||
        this.socket.readyState !== WebSocket.OPEN
      ) {
        return;
      }
      try {
        this.socket.send(serializeRealtimeMessage(createConnectionPingMessage()));
      } catch {
        // close path will reconnect if needed
      }
    }, this.heartbeatIntervalMs);
  }

  private armHealthyReset(generation: number): void {
    this.clearHealthyTimer();
    this.healthyTimer = setTimeout(() => {
      if (generation !== this.generation) {
        return;
      }
      this.reconnectAttempt = 0;
    }, this.healthyResetMs);
  }

  private scheduleReconnect(generation: number): void {
    if (!this.shouldRun || this.stopped || generation !== this.generation) {
      return;
    }
    if (this.reconnectAttempt >= this.reconnectMaxAttempts) {
      this.setSnapshot({
        phase: 'error',
        connectionId: null,
        protocolVersion: null,
        errorCode: 'INTERNAL_ERROR',
        errorMessage: 'Unable to maintain the realtime connection.',
        lastReadyAt: this.snapshot.lastReadyAt,
      });
      return;
    }

    const attempt = this.reconnectAttempt;
    this.reconnectAttempt += 1;
    const base = Math.min(this.reconnectMaxDelayMs, this.reconnectInitialDelayMs * 2 ** attempt);
    const delay = Math.floor(base * (0.5 + this.random() * 0.5));

    this.setSnapshot({
      phase: 'reconnecting',
      connectionId: null,
      protocolVersion: null,
      errorCode: null,
      errorMessage: null,
      lastReadyAt: this.snapshot.lastReadyAt,
    });

    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      void this.connect(true);
    }, delay);
  }

  private failTerminal(
    code: RealtimeErrorCode | string,
    message: string,
    generation: number,
  ): void {
    if (generation !== this.generation) {
      return;
    }
    this.shouldRun = false;
    this.clearReconnectTimer();
    this.clearHeartbeatTimer();
    this.clearHealthyTimer();
    this.closeSocket(generation, true);
    this.setSnapshot({
      phase: 'error',
      connectionId: null,
      protocolVersion: null,
      errorCode: code,
      errorMessage: message,
      lastReadyAt: null,
    });
  }

  private async readAuthCookieHeader(): Promise<string> {
    if (this.options.readCookieHeader) {
      return this.options.readCookieHeader();
    }
    const session = getDesktopAuthSession();
    const cookies = await session.cookies.get({ url: this.options.config.apiOrigin });
    return cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
  }

  private closeSocket(generation: number, sendCloseFrame: boolean): void {
    const socket = this.socket;
    this.socket = null;
    if (!socket) {
      return;
    }
    try {
      if (sendCloseFrame && socket.readyState === WebSocket.OPEN) {
        socket.send(serializeRealtimeMessage(createConnectionCloseMessage()));
      }
    } catch {
      // ignore
    }
    try {
      socket.close();
    } catch {
      // ignore
    }
    void generation;
  }

  private clearHeartbeatTimer(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearHealthyTimer(): void {
    if (this.healthyTimer) {
      clearTimeout(this.healthyTimer);
      this.healthyTimer = null;
    }
  }

  private setSnapshot(next: RealtimeClientSnapshot): void {
    this.snapshot = next;
    for (const listener of this.listeners) {
      listener(next);
    }
  }

  private emitProtocol(message: ServerToClientMessage): void {
    for (const listener of this.protocolListeners) {
      listener(message);
    }
  }
}

export function createRealtimeConnectionIdForTests(): string {
  return randomUUID();
}

export { REALTIME_PROTOCOL_VERSION };
