import { randomUUID } from 'node:crypto';

import { getObservabilityContext, runWithObservabilityContext } from './context.js';
import { redactValue } from './redact.js';

/**
 * Lightweight local tracing (M51).
 * Creates span objects for correlation; does not export to an external collector
 * unless an exporter is explicitly registered. Distinguishes instrumentation from export.
 */

export type SpanStatus = 'ok' | 'error' | 'cancelled';

export interface SpanAttributes {
  readonly [key: string]: string | number | boolean | null | undefined;
}

export interface SpanRecord {
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly name: string;
  readonly service?: string;
  readonly startedAt: string;
  readonly endedAt?: string;
  readonly durationMs?: number;
  readonly status: SpanStatus;
  readonly attributes: SpanAttributes;
}

export type SpanExporter = (span: SpanRecord) => void;

const exporters: SpanExporter[] = [];
const localSpans: SpanRecord[] = [];
const MAX_LOCAL_SPANS = 200;

export function registerSpanExporter(exporter: SpanExporter): () => void {
  exporters.push(exporter);
  return () => {
    const index = exporters.indexOf(exporter);
    if (index >= 0) {
      exporters.splice(index, 1);
    }
  };
}

export function getLocalSpans(): readonly SpanRecord[] {
  return [...localSpans];
}

export function clearLocalSpans(): void {
  localSpans.length = 0;
}

function sanitizeAttributes(attributes?: SpanAttributes): SpanAttributes {
  const redacted = redactValue(attributes ?? {}) as Record<string, unknown>;
  const out: Record<string, string | number | boolean | null> = {};
  if (!redacted || typeof redacted !== 'object' || Array.isArray(redacted)) {
    return out;
  }
  for (const [key, value] of Object.entries(redacted)) {
    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      out[key] = value;
    }
  }
  return out;
}

function emit(span: SpanRecord): void {
  localSpans.push(span);
  if (localSpans.length > MAX_LOCAL_SPANS) {
    localSpans.splice(0, localSpans.length - MAX_LOCAL_SPANS);
  }
  for (const exporter of exporters) {
    try {
      exporter(span);
    } catch {
      // Export must never break the operation.
    }
  }
}

export interface ActiveSpan {
  readonly traceId: string;
  readonly spanId: string;
  setStatus(status: SpanStatus): void;
  setAttributes(attributes: SpanAttributes): void;
  end(): void;
}

/**
 * Start a local span. Parent is taken from ALS when present.
 * Does not perform remote export by default.
 */
export function startSpan(
  name: string,
  attributes?: SpanAttributes,
  options?: { readonly service?: string },
): ActiveSpan {
  const ctx = getObservabilityContext();
  const traceId = ctx?.traceId ?? randomUUID();
  const spanId = randomUUID();
  const parentSpanId = ctx?.spanId;
  const started = Date.now();
  let status: SpanStatus = 'ok';
  let attrs = sanitizeAttributes(attributes);
  let ended = false;

  return {
    traceId,
    spanId,
    setStatus(next) {
      status = next;
    },
    setAttributes(next) {
      attrs = { ...attrs, ...sanitizeAttributes(next) };
    },
    end() {
      if (ended) {
        return;
      }
      ended = true;
      const durationMs = Math.max(0, Date.now() - started);
      emit({
        traceId,
        spanId,
        parentSpanId,
        name,
        service: options?.service ?? ctx?.service,
        startedAt: new Date(started).toISOString(),
        endedAt: new Date().toISOString(),
        durationMs,
        status,
        attributes: attrs,
      });
    },
  };
}

export async function withSpan<T>(
  name: string,
  work: (span: ActiveSpan) => Promise<T>,
  attributes?: SpanAttributes,
  options?: { readonly service?: string },
): Promise<T> {
  const span = startSpan(name, attributes, options);
  const ctx = getObservabilityContext();
  const nextContext = {
    correlationId: ctx?.correlationId ?? span.traceId,
    service: options?.service ?? ctx?.service,
    component: ctx?.component,
    jobName: ctx?.jobName,
    jobId: ctx?.jobId,
    routeTemplate: ctx?.routeTemplate,
    traceId: span.traceId,
    spanId: span.spanId,
  };

  try {
    const result = await runWithObservabilityContext(nextContext, () => work(span));
    span.end();
    return result;
  } catch (error) {
    span.setStatus(error instanceof Error && /abort|cancel/i.test(error.name) ? 'cancelled' : 'error');
    span.end();
    throw error;
  }
}
