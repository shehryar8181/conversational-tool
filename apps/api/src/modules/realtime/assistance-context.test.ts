import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AssistanceConfig } from '@project/config';

import { AssistanceContextRegistry } from './assistance-context.js';

function testAssistanceConfig(overrides: Partial<AssistanceConfig> = {}): AssistanceConfig {
  return {
    enabled: true,
    textProvider: 'openai',
    openaiApiKey: null,
    model: 'gpt-4.1-nano',
    visionModel: 'gpt-4.1-nano',
    requestTimeoutMs: 20_000,
    maxOutputTokens: 1_200,
    maxContextSegments: 4,
    maxSegmentChars: 100,
    maxSuggestionChars: 4_000,
    autoDebounceMs: 50,
    autoCooldownMs: 250,
    continuationWindowMs: 3_500,
    maxGenerationsPerWindow: 2,
    generationWindowMs: 60_000,
    maxConcurrentPerStream: 1,
    maxGlobalConcurrent: 1,
    ...overrides,
  };
}

describe('AssistanceContextRegistry (Phase 4 adversarial)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('blocks overlapping beginGeneration on the same stream until endGeneration', () => {
    const registry = new AssistanceContextRegistry(testAssistanceConfig({ maxGlobalConcurrent: 2 }));
    registry.ensure('stream-a', 'conn-a', 'user-a');

    const first = registry.beginGeneration('stream-a', 'req-1');
    expect(first).not.toBeNull();
    expect(registry.get('stream-a')?.generationSeq).toBe(1);
    expect(registry.get('stream-a')?.activeRequestId).toBe('req-1');

    expect(registry.beginGeneration('stream-a', 'req-2')).toBeNull();
    expect(registry.get('stream-a')?.generationSeq).toBe(1);

    registry.endGeneration('stream-a', 'req-1');
    const second = registry.beginGeneration('stream-a', 'req-2');
    expect(second).not.toBeNull();
    expect(registry.get('stream-a')?.generationSeq).toBe(2);
  });

  it('enforces the global concurrent generation cap across streams', () => {
    const registry = new AssistanceContextRegistry(testAssistanceConfig({ maxGlobalConcurrent: 1 }));
    registry.ensure('stream-a', 'conn-a', 'user-a');
    registry.ensure('stream-b', 'conn-b', 'user-b');

    expect(registry.beginGeneration('stream-a', 'req-a')).not.toBeNull();
    expect(registry.beginGeneration('stream-b', 'req-b')).toBeNull();

    registry.endGeneration('stream-a', 'req-a');
    expect(registry.beginGeneration('stream-b', 'req-b')).not.toBeNull();
  });

  it('enforces per-stream generation rate window without retry storms', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    const registry = new AssistanceContextRegistry(
      testAssistanceConfig({
        maxGlobalConcurrent: 4,
        maxGenerationsPerWindow: 2,
        generationWindowMs: 60_000,
      }),
    );
    registry.ensure('stream-a', 'conn-a', 'user-a');

    expect(registry.beginGeneration('stream-a', 'req-1')).not.toBeNull();
    registry.endGeneration('stream-a', 'req-1');
    expect(registry.beginGeneration('stream-a', 'req-2')).not.toBeNull();
    registry.endGeneration('stream-a', 'req-2');
    expect(registry.beginGeneration('stream-a', 'req-3')).toBeNull();

    vi.setSystemTime(new Date('2026-01-01T00:01:01.000Z'));
    expect(registry.beginGeneration('stream-a', 'req-3')).not.toBeNull();
  });

  it('abortActiveGeneration aborts the signal and frees the slot without clearing pending auto work', () => {
    const registry = new AssistanceContextRegistry(testAssistanceConfig());
    const ctx = registry.ensure('stream-a', 'conn-a', 'user-a');
    ctx.pendingAutoSegmentId = 'seg-pending';
    ctx.pendingTurn = {
      segmentIds: ['seg-1'],
      startedAtMs: 1,
      lastSegmentAtMs: 1,
      provisionalQuestionText: 'What is REST?',
      phase: 'awaiting-continuation',
    };

    const controller = registry.beginGeneration('stream-a', 'req-1');
    expect(controller).not.toBeNull();
    expect(controller!.signal.aborted).toBe(false);

    registry.abortActiveGeneration('stream-a');

    expect(controller!.signal.aborted).toBe(true);
    expect(registry.get('stream-a')?.activeRequestId).toBeNull();
    expect(registry.get('stream-a')?.pendingAutoSegmentId).toBe('seg-pending');
    expect(registry.get('stream-a')?.pendingTurn?.provisionalQuestionText).toBe('What is REST?');
  });

  it('cancelActive clears timers, pending turn, and aborts generation', () => {
    vi.useFakeTimers();
    const registry = new AssistanceContextRegistry(testAssistanceConfig());
    const ctx = registry.ensure('stream-a', 'conn-a', 'user-a');
    ctx.debounceTimer = setTimeout(() => undefined, 5_000);
    ctx.continuationTimer = setTimeout(() => undefined, 5_000);
    ctx.pendingAutoSegmentId = 'seg-x';
    ctx.pendingTurn = {
      segmentIds: ['seg-1'],
      startedAtMs: 1,
      lastSegmentAtMs: 1,
      provisionalQuestionText: 'Hello?',
      phase: 'awaiting-continuation',
    };

    const controller = registry.beginGeneration('stream-a', 'req-1');
    registry.cancelActive('stream-a');

    expect(controller!.signal.aborted).toBe(true);
    expect(ctx.activeRequestId).toBeNull();
    expect(ctx.debounceTimer).toBeNull();
    expect(ctx.continuationTimer).toBeNull();
    expect(ctx.pendingAutoSegmentId).toBeNull();
    expect(ctx.pendingTurn).toBeNull();
  });

  it('merges duplicate-ish finals, truncates segment text, and drops empty finals', () => {
    const registry = new AssistanceContextRegistry(
      testAssistanceConfig({ maxSegmentChars: 20, maxContextSegments: 3 }),
    );
    registry.ensure('stream-a', 'conn-a', 'user-a');

    registry.appendFinalSegment('stream-a', {
      segmentId: 's1',
      text: 'What is authentication and authorization really',
      language: 'en',
      finalizedAtMs: 100,
    });
    registry.appendFinalSegment('stream-a', {
      segmentId: 's2',
      text: 'What is authentication',
      language: 'en',
      finalizedAtMs: 110,
    });
    registry.appendFinalSegment('stream-a', {
      segmentId: 'empty',
      text: '   ',
      language: 'en',
      finalizedAtMs: 120,
    });

    const segments = registry.get('stream-a')?.segments ?? [];
    expect(segments).toHaveLength(1);
    expect(segments[0]?.text.length).toBeLessThanOrEqual(20);
    expect(segments[0]?.segmentId).toBe('s1');
  });

  it('clearByConnection removes only the matching connection streams', () => {
    const registry = new AssistanceContextRegistry(testAssistanceConfig({ maxGlobalConcurrent: 2 }));
    registry.ensure('stream-a', 'conn-a', 'user-a');
    registry.ensure('stream-b', 'conn-b', 'user-b');
    registry.beginGeneration('stream-a', 'req-a');

    registry.clearByConnection('conn-a');

    expect(registry.get('stream-a')).toBeUndefined();
    expect(registry.get('stream-b')).toBeDefined();
  });
});
