import { describe, expect, it } from 'vitest';

import type { RealtimeEvent } from './index.js';

describe('@project/realtime', () => {
  it('exports realtime event contracts', () => {
    const event: RealtimeEvent = {
      type: 'heartbeat',
      occurredAt: new Date(0).toISOString(),
      payload: { clientId: 'desktop-1' },
    };
    expect(event.type).toBe('heartbeat');
  });
});
