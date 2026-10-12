import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  bindObservabilityContext,
  clearLocalSpans,
  createConsoleLogger,
  createCorrelationId,
  createErrorReporter,
  createOperationalMetrics,
  getLocalSpans,
  resetSharedMetricsForTests,
  runWithObservabilityContextAsync,
  sanitizeCorrelationId,
  startSpan,
  withSpan,
} from './index.js';

describe('correlation context', () => {
  it('sanitizes incoming ids and isolates concurrent contexts', async () => {
    expect(sanitizeCorrelationId('bad id with spaces')).toBeUndefined();
    expect(sanitizeCorrelationId('ok-id_1.2')).toBe('ok-id_1.2');

    const seen: string[] = [];
    await Promise.all([
      runWithObservabilityContextAsync(
        bindObservabilityContext({ correlationId: createCorrelationId(), service: 'a' }),
        async () => {
          await new Promise((r) => setTimeout(r, 20));
          const { getCorrelationId } = await import('./context.js');
          seen.push(`a:${getCorrelationId()}`);
        },
      ),
      runWithObservabilityContextAsync(
        bindObservabilityContext({ correlationId: createCorrelationId(), service: 'b' }),
        async () => {
          await new Promise((r) => setTimeout(r, 5));
          const { getCorrelationId } = await import('./context.js');
          seen.push(`b:${getCorrelationId()}`);
        },
      ),
    ]);
    expect(seen).toHaveLength(2);
    expect(seen[0]).not.toEqual(seen[1]);
  });
});

describe('logger', () => {
  it('writes structured JSON and attaches correlation id', async () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const logger = createConsoleLogger({ serviceName: 'api', environment: 'test' });
    await runWithObservabilityContextAsync(
      bindObservabilityContext({ correlationId: 'corr-test-1' }),
      async () => {
        logger.info('hello', { password: 'nope', route: 'GET /health' });
      },
    );
    expect(spy).toHaveBeenCalled();
    const payload = JSON.parse(String(spy.mock.calls[0]?.[0])) as Record<string, unknown>;
    expect(payload.service).toBe('api');
    expect(payload.correlationId).toBe('corr-test-1');
    expect(payload.password).toBe('REDACTED');
    expect(payload.message).toBe('hello');
    spy.mockRestore();
  });

  it('does not throw when fields are exotic', () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const logger = createConsoleLogger('api');
    expect(() => logger.info('x', { weird: undefined })).not.toThrow();
    spy.mockRestore();
  });
});

describe('error reporter', () => {
  it('captures unexpected errors and skips expected denials', () => {
    const reporter = createErrorReporter({ serviceName: 'api', environment: 'test' });
    const unexpected = reporter.captureException({
      error: new Error('boom'),
      category: 'internal',
      severity: 'unexpected',
    });
    expect(unexpected?.id).toBeTruthy();
    expect(reporter.getBufferedEvents()).toHaveLength(1);

    const expected = reporter.captureException({
      error: Object.assign(new Error('nope'), { code: 'VALIDATION_ERROR' }),
    });
    expect(expected).toBeNull();
  });

  it('does not claim remote delivery without configuration', async () => {
    const fetchImpl = vi.fn(async () => new Response('ok'));
    const reporter = createErrorReporter({
      serviceName: 'api',
      remote: { enabled: false, endpointUrl: 'https://example.com', fetchImpl },
    });
    reporter.captureException({ error: new Error('x'), severity: 'unexpected' });
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('metrics', () => {
  afterEach(() => {
    resetSharedMetricsForTests();
  });

  it('records counters and durations with bounded labels', () => {
    const metrics = createOperationalMetrics();
    metrics.incrementCounter('http.requests', { method: 'GET', outcome: '2xx' });
    metrics.observeDurationMs('http.request.duration_ms', 12.5, { method: 'GET' });
    metrics.incrementCounter('http.requests', {
      method: 'GET',
      outcome: '2xx',
      email: 'user@example.com',
    });
    const snap = metrics.snapshot();
    expect(snap.counters[0]?.value).toBe(2);
    expect(snap.counters[0]?.labels.email).toBeUndefined();
    expect(snap.histograms[0]?.count).toBe(1);
  });
});

describe('local tracing', () => {
  afterEach(() => {
    clearLocalSpans();
  });

  it('records parent/child local spans without remote export', async () => {
    await withSpan('http.request', async (parent) => {
      expect(parent.spanId).toBeTruthy();
      const child = startSpan('db.query', { table: 'users' });
      child.end();
    });
    const spans = getLocalSpans();
    expect(spans.length).toBeGreaterThanOrEqual(2);
    expect(spans.every((s) => s.attributes.password === undefined)).toBe(true);
  });
});
