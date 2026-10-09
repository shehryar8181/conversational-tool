import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';

import {
  REALTIME_PROTOCOL_VERSION,
  createConnectionErrorMessage,
  createConnectionReadyMessage,
  serializeRealtimeMessage,
} from '@project/realtime';

import { DesktopRealtimeClient } from './realtime-client.js';

class FakeSocket extends EventEmitter {
  readyState = 0;
  sent: string[] = [];

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = 3;
    this.emit('close', 1000);
  }

  open(): void {
    this.readyState = 1;
    this.emit('open');
  }

  pushMessage(text: string): void {
    this.emit('message', text, false);
  }
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function createClient(getCreated: (socket: FakeSocket) => void): DesktopRealtimeClient {
  return new DesktopRealtimeClient({
    config: {
      apiOrigin: 'http://localhost:3001',
      webOrigin: 'http://localhost:3000',
      authRequestOrigin: 'http://localhost:5173',
      authBasePath: '/api/v1/auth',
      apiV1Prefix: '/api/v1',
      isPackaged: false,
    },
    readCookieHeader: async () => 'better-auth.session_token=test',
    webSocketFactory: class {
      constructor() {
        const socket = new FakeSocket();
        getCreated(socket);
        return socket;
      }
    } as never,
    random: () => 0,
    reconnectInitialDelayMs: 1000,
  });
}

describe('DesktopRealtimeClient', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts idle and reaches connected only after ready', async () => {
    let created: FakeSocket | null = null;
    const client = createClient((socket) => {
      created = socket;
    });

    expect(client.getSnapshot().phase).toBe('idle');
    client.start();
    expect(client.getSnapshot().phase).toBe('connecting');
    await flush();
    expect(created).not.toBeNull();
    created!.open();
    created!.pushMessage(
      serializeRealtimeMessage(
        createConnectionReadyMessage({
          connectionId: '550e8400-e29b-41d4-a716-446655440000',
          protocolVersion: REALTIME_PROTOCOL_VERSION,
        }),
      ),
    );
    expect(client.getSnapshot().phase).toBe('connected');
    expect(client.getSnapshot().connectionId).toBe('550e8400-e29b-41d4-a716-446655440000');

    client.stop('sign-out');
    expect(client.getSnapshot().phase).toBe('idle');
  });

  it('does not reconnect after sign-out', async () => {
    vi.useFakeTimers();
    let created: FakeSocket | null = null;
    const client = createClient((socket) => {
      created = socket;
      queueMicrotask(() => socket.open());
    });

    client.start();
    await vi.advanceTimersByTimeAsync(0);
    await flush();
    created!.pushMessage(
      serializeRealtimeMessage(
        createConnectionReadyMessage({
          connectionId: '550e8400-e29b-41d4-a716-446655440000',
          protocolVersion: REALTIME_PROTOCOL_VERSION,
        }),
      ),
    );
    client.stop('sign-out');
    created!.emit('close', 1006);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(client.getSnapshot().phase).toBe('idle');
  });

  it('treats terminal auth errors as non-retrying failures', async () => {
    let created: FakeSocket | null = null;
    const client = createClient((socket) => {
      created = socket;
    });

    client.start();
    await flush();
    expect(created).not.toBeNull();
    created!.open();
    created!.pushMessage(serializeRealtimeMessage(createConnectionErrorMessage('UNAUTHENTICATED')));
    expect(client.getSnapshot().phase).toBe('error');
    expect(client.getSnapshot().errorCode).toBe('UNAUTHENTICATED');
  });
});
