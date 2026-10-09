import { describe, expect, it } from 'vitest';

import { REALTIME_PROTOCOL_VERSION } from './constants.js';
import {
  createConnectionErrorMessage,
  createConnectionPingMessage,
  createConnectionPongMessage,
  createConnectionReadyMessage,
  deriveRealtimeWebSocketUrl,
  parseClientToServerMessage,
  parseServerToClientMessage,
  serializeRealtimeMessage,
} from './serialize.js';

describe('realtime protocol', () => {
  it('round-trips a valid ping message', () => {
    const ping = createConnectionPingMessage({ nonce: 'abc' });
    const text = serializeRealtimeMessage(ping);
    const parsed = parseClientToServerMessage(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok && parsed.message.type === 'connection.ping') {
      expect(parsed.message.protocolVersion).toBe(REALTIME_PROTOCOL_VERSION);
      expect(parsed.message.payload.nonce).toBe('abc');
    }
  });

  it('rejects unsupported protocol versions', () => {
    const ping = createConnectionPingMessage();
    const raw = JSON.stringify({ ...ping, protocolVersion: 99 });
    const parsed = parseClientToServerMessage(raw);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.code).toBe('UNSUPPORTED_PROTOCOL_VERSION');
    }
  });

  it('rejects unknown message types', () => {
    const ping = createConnectionPingMessage();
    const raw = JSON.stringify({ ...ping, type: 'conversation.create' });
    const parsed = parseClientToServerMessage(raw);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.code).toBe('UNSUPPORTED_MESSAGE_TYPE');
    }
  });

  it('rejects malformed JSON and binary frames', () => {
    expect(parseClientToServerMessage('{not-json').ok).toBe(false);
    expect(parseClientToServerMessage(Buffer.from('ping')).ok).toBe(false);
  });

  it('rejects invalid message ids, timestamps, and extra fields', () => {
    const ping = createConnectionPingMessage();
    expect(
      parseClientToServerMessage(JSON.stringify({ ...ping, messageId: 'not-a-uuid' })).ok,
    ).toBe(false);
    expect(parseClientToServerMessage(JSON.stringify({ ...ping, timestamp: 'yesterday' })).ok).toBe(
      false,
    );
    expect(
      parseClientToServerMessage(
        JSON.stringify({ ...ping, payload: { nonce: 'x', unexpected: true } }),
      ).ok,
    ).toBe(false);
  });

  it('rejects oversized payloads', () => {
    const huge = 'x'.repeat(40_000);
    const result = parseClientToServerMessage(huge);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('MESSAGE_TOO_LARGE');
    }
  });

  it('builds correlated ready/pong/error messages', () => {
    const ready = createConnectionReadyMessage({
      connectionId: '550e8400-e29b-41d4-a716-446655440000',
      protocolVersion: REALTIME_PROTOCOL_VERSION,
    });
    expect(parseServerToClientMessage(serializeRealtimeMessage(ready)).ok).toBe(true);

    const ping = createConnectionPingMessage();
    const pong = createConnectionPongMessage(ping.messageId);
    const parsedPong = parseServerToClientMessage(serializeRealtimeMessage(pong));
    expect(parsedPong.ok).toBe(true);
    if (parsedPong.ok && parsedPong.message.type === 'connection.pong') {
      expect(parsedPong.message.payload.replyToMessageId).toBe(ping.messageId);
    }

    const error = createConnectionErrorMessage('INVALID_MESSAGE');
    expect(error.payload.recoverable).toBe(true);
    expect(error.payload.message).not.toMatch(/stack|sql/i);
  });

  it('derives websocket urls from api origins', () => {
    expect(deriveRealtimeWebSocketUrl('http://localhost:3001')).toBe(
      'ws://localhost:3001/api/v1/realtime',
    );
    expect(deriveRealtimeWebSocketUrl('https://api.example.com')).toBe(
      'wss://api.example.com/api/v1/realtime',
    );
  });
});
