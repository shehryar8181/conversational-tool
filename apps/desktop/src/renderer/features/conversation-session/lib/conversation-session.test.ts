import { describe, expect, it } from 'vitest';

import {
  beginTurn,
  canAcceptTurns,
  canTransitionSession,
  canTransitionTurn,
  createActiveSession,
  doesActionCreateNewSession,
  endSessionSnapshot,
  isStaleSessionGeneration,
} from './conversation-session.js';

describe('conversation session lifecycle', () => {
  it('creates an active session with a stable identity and generation', () => {
    const session = createActiveSession({
      conversationSessionId: '11111111-1111-4111-8111-111111111111',
      sessionGeneration: 1,
      startedAtMs: 1_000,
    });
    expect(session.phase).toBe('active');
    expect(session.conversationSessionId).toBe('11111111-1111-4111-8111-111111111111');
    expect(session.sessionGeneration).toBe(1);
    expect(session.activeTurn).toBeNull();
    expect(canAcceptTurns(session.phase)).toBe(true);
  });

  it('ends a session and rejects further turns', () => {
    const active = createActiveSession({
      conversationSessionId: '11111111-1111-4111-8111-111111111111',
      sessionGeneration: 2,
      startedAtMs: 1_000,
    });
    const ended = endSessionSnapshot(active, 2_000);
    expect(ended.phase).toBe('ended');
    expect(ended.endedAtMs).toBe(2_000);
    expect(ended.activeTurn).toBeNull();
    expect(canAcceptTurns(ended.phase)).toBe(false);
  });

  it('marks stale generations after reset', () => {
    expect(isStaleSessionGeneration(3, 2)).toBe(true);
    expect(isStaleSessionGeneration(3, 3)).toBe(false);
  });

  it('allows valid session transitions and rejects impossible ones', () => {
    expect(canTransitionSession('active', 'resetting')).toBe(true);
    expect(canTransitionSession('active', 'ended')).toBe(true);
    expect(canTransitionSession('ended', 'active')).toBe(true);
    expect(canTransitionSession('idle', 'active')).toBe(true);
  });

  it('tracks turn transitions without treating streaming as a new turn', () => {
    const turn = beginTurn({
      turnId: '22222222-2222-4222-8222-222222222222',
      requestId: '33333333-3333-4333-8333-333333333333',
      createdAtMs: 5_000,
      phase: 'processing',
    });
    expect(canTransitionTurn(turn.phase, 'streaming')).toBe(true);
    expect(canTransitionTurn('streaming', 'completed')).toBe(true);
    expect(canTransitionTurn('completed', 'processing')).toBe(false);
    expect(canTransitionTurn('canceled', 'completed')).toBe(false);
  });

  it('does not treat mode change, capture, or reconnect as a new session', () => {
    expect(doesActionCreateNewSession('mode_change')).toBe(false);
    expect(doesActionCreateNewSession('capture_replace')).toBe(false);
    expect(doesActionCreateNewSession('transport_reconnect')).toBe(false);
    expect(doesActionCreateNewSession('partial_transcript')).toBe(false);
    expect(doesActionCreateNewSession('answer_delta')).toBe(false);
    expect(doesActionCreateNewSession('new_session')).toBe(true);
    expect(doesActionCreateNewSession('reset_session')).toBe(true);
  });
});
