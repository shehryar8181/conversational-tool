import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

/**
 * Request/job correlation context (M51).
 * Never embeds email, user IDs, prompts, or secrets in generated identifiers.
 */

export interface ObservabilityContext {
  readonly correlationId: string;
  readonly service?: string;
  readonly component?: string;
  readonly jobName?: string;
  readonly jobId?: string;
  readonly routeTemplate?: string;
  readonly spanId?: string;
  readonly traceId?: string;
}

const storage = new AsyncLocalStorage<ObservabilityContext>();

const CORRELATION_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

export function createCorrelationId(): string {
  return randomUUID();
}

/**
 * Validate an untrusted incoming correlation/request ID.
 * Invalid values are ignored so callers fall back to a generated ID.
 */
export function sanitizeCorrelationId(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (!CORRELATION_PATTERN.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

export function getObservabilityContext(): ObservabilityContext | undefined {
  return storage.getStore();
}

export function getCorrelationId(): string | undefined {
  return storage.getStore()?.correlationId;
}

export function runWithObservabilityContext<T>(
  context: ObservabilityContext,
  work: () => T,
): T {
  return storage.run(context, work);
}

export async function runWithObservabilityContextAsync<T>(
  context: ObservabilityContext,
  work: () => Promise<T>,
): Promise<T> {
  return storage.run(context, work);
}

/**
 * Bind context for the remainder of the current async resource (e.g. Fastify request).
 * Prefer runWith* when wrapping a discrete unit of work.
 */
export function enterObservabilityContext(context: ObservabilityContext): void {
  storage.enterWith(context);
}

export function bindObservabilityContext(
  partial: Partial<ObservabilityContext> & { readonly correlationId?: string },
): ObservabilityContext {
  const current = storage.getStore();
  return {
    correlationId:
      sanitizeCorrelationId(partial.correlationId) ??
      current?.correlationId ??
      createCorrelationId(),
    service: partial.service ?? current?.service,
    component: partial.component ?? current?.component,
    jobName: partial.jobName ?? current?.jobName,
    jobId: partial.jobId ?? current?.jobId,
    routeTemplate: partial.routeTemplate ?? current?.routeTemplate,
    spanId: partial.spanId ?? current?.spanId,
    traceId: partial.traceId ?? current?.traceId,
  };
}
