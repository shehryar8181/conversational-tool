import { describe, expect, it } from 'vitest';

import {
  REALTIME_PROTOCOL_VERSION,
  createConnectionPingMessage,
  type RealtimeEvent,
} from './index.js';

describe('@project/realtime', () => {
  it('exports the versioned protocol helpers', () => {
    const ping = createConnectionPingMessage();
    expect(ping.protocolVersion).toBe(REALTIME_PROTOCOL_VERSION);
    expect(ping.type).toBe('connection.ping');
  });

  it('keeps deprecated placeholder event typing for transitional imports', () => {
    const event: RealtimeEvent = {
      type: 'heartbeat',
      occurredAt: new Date(0).toISOString(),
      payload: { clientId: 'desktop-1' },
    };
    expect(event.type).toBe('heartbeat');
  });
});
