import { getObservabilityContext } from './context.js';
import { createConsoleLogger, type Logger } from './logger.js';
import { redactValue, sanitizeErrorMessage } from './redact.js';

export type ErrorCategory =
  | 'validation'
  | 'authentication'
  | 'authorization'
  | 'quota'
  | 'not_found'
  | 'provider'
  | 'persistence'
  | 'job'
  | 'cancellation'
  | 'internal'
  | 'dependency'
  | 'unknown';

export type ErrorSeverity = 'expected' | 'operational' | 'unexpected';

export interface CapturedErrorEvent {
  readonly id: string;
  readonly timestamp: string;
  readonly category: ErrorCategory;
  readonly severity: ErrorSeverity;
  readonly message: string;
  readonly errorName?: string;
  readonly correlationId?: string;
  readonly service?: string;
  readonly component?: string;
  readonly tags?: Readonly<Record<string, string>>;
  readonly fingerprint?: string;
}

export interface CaptureErrorInput {
  readonly error: unknown;
  readonly category?: ErrorCategory;
  readonly severity?: ErrorSeverity;
  readonly component?: string;
  readonly tags?: Readonly<Record<string, string>>;
  /** When true, skip unexpected-error capture for expected denials. */
  readonly expected?: boolean;
}

export interface ErrorReporter {
  captureException(input: CaptureErrorInput): CapturedErrorEvent | null;
  captureMessage(
    message: string,
    input?: Omit<CaptureErrorInput, 'error'> & { readonly category?: ErrorCategory },
  ): CapturedErrorEvent | null;
  /** In-memory events for tests / local diagnostics. */
  getBufferedEvents(): readonly CapturedErrorEvent[];
  clearBuffer(): void;
}

export interface ErrorReporterOptions {
  readonly serviceName: string;
  readonly environment?: string;
  readonly logger?: Logger;
  /** Max events retained in the local buffer. */
  readonly maxBuffer?: number;
  /**
   * Optional remote delivery. Disabled unless explicitly configured.
   * Must never receive personal content — payload is already redacted.
   */
  readonly remote?: {
    readonly enabled: boolean;
    readonly endpointUrl?: string;
    readonly timeoutMs?: number;
    readonly fetchImpl?: typeof fetch;
  };
}

function classifyDefault(error: unknown): { category: ErrorCategory; severity: ErrorSeverity } {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code?: unknown }).code ?? '');
    if (/VALIDAT|BAD_REQUEST/i.test(code)) {
      return { category: 'validation', severity: 'expected' };
    }
    if (/UNAUTHENTICATED/i.test(code)) {
      return { category: 'authentication', severity: 'expected' };
    }
    if (/FORBIDDEN|FEATURE_DISABLED|ENTITLEMENT/i.test(code)) {
      return { category: 'authorization', severity: 'expected' };
    }
    if (/QUOTA|RATE_LIMIT/i.test(code)) {
      return { category: 'quota', severity: 'expected' };
    }
    if (/NOT_FOUND/i.test(code)) {
      return { category: 'not_found', severity: 'expected' };
    }
    if (/DEPENDENCY/i.test(code)) {
      return { category: 'dependency', severity: 'operational' };
    }
  }
  if (error instanceof Error && /abort|cancel/i.test(error.name + error.message)) {
    return { category: 'cancellation', severity: 'expected' };
  }
  return { category: 'internal', severity: 'unexpected' };
}

function fingerprintFor(event: {
  category: ErrorCategory;
  errorName?: string;
  message: string;
  component?: string;
}): string {
  return [event.category, event.errorName ?? '', event.component ?? '', event.message.slice(0, 80)]
    .join('|')
    .toLowerCase();
}

/**
 * Local-first error reporter with optional remote webhook delivery (M51).
 * Remote delivery is off by default and never blocks the caller.
 */
export function createErrorReporter(options: ErrorReporterOptions): ErrorReporter {
  const logger = options.logger ?? createConsoleLogger(options.serviceName);
  const maxBuffer = options.maxBuffer ?? 100;
  const buffer: CapturedErrorEvent[] = [];
  const recentFingerprints = new Map<string, number>();
  const DEDUPE_WINDOW_MS = 60_000;

  const push = (event: CapturedErrorEvent): void => {
    buffer.push(event);
    if (buffer.length > maxBuffer) {
      buffer.splice(0, buffer.length - maxBuffer);
    }
  };

  const maybeRemote = (event: CapturedErrorEvent): void => {
    const remote = options.remote;
    if (!remote?.enabled || !remote.endpointUrl) {
      return;
    }
    const fetchImpl = remote.fetchImpl ?? globalThis.fetch;
    if (!fetchImpl) {
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), remote.timeoutMs ?? 2_000);
    void fetchImpl(remote.endpointUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        ...event,
        environment: options.environment,
        service: options.serviceName,
      }),
      signal: controller.signal,
    })
      .catch(() => {
        // Remote delivery failure must never affect the application.
        logger.warn('error-report-remote-failed', { eventId: event.id });
      })
      .finally(() => clearTimeout(timeout));
  };

  return {
    captureException(input) {
      try {
        if (input.expected) {
          return null;
        }
        const classified = classifyDefault(input.error);
        const category = input.category ?? classified.category;
        const severity = input.severity ?? classified.severity;
        if (severity === 'expected') {
          return null;
        }

        const err = input.error instanceof Error ? input.error : undefined;
        const message = sanitizeErrorMessage(
          err?.message ?? (typeof input.error === 'string' ? input.error : 'Unexpected error'),
        );
        const ctx = getObservabilityContext();
        const tags = redactValue(input.tags ?? {}) as Record<string, string> | null;
        const safeTags: Record<string, string> = {};
        if (tags && typeof tags === 'object') {
          for (const [k, v] of Object.entries(tags)) {
            if (typeof v === 'string') {
              safeTags[k] = v.slice(0, 64);
            }
          }
        }

        const event: CapturedErrorEvent = {
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          category,
          severity,
          message,
          errorName: err?.name,
          correlationId: ctx?.correlationId,
          service: options.serviceName,
          component: input.component ?? ctx?.component,
          tags: Object.keys(safeTags).length > 0 ? safeTags : undefined,
          fingerprint: fingerprintFor({
            category,
            errorName: err?.name,
            message,
            component: input.component ?? ctx?.component,
          }),
        };

        const last = recentFingerprints.get(event.fingerprint!);
        const now = Date.now();
        if (last && now - last < DEDUPE_WINDOW_MS) {
          return event;
        }
        recentFingerprints.set(event.fingerprint!, now);

        push(event);
        logger.error('unexpected-error', {
          errorCategory: event.category,
          errorSeverity: event.severity,
          errorName: event.errorName ?? null,
          eventId: event.id,
          fingerprint: event.fingerprint ?? null,
        });
        maybeRemote(event);
        return event;
      } catch {
        return null;
      }
    },

    captureMessage(message, input = {}) {
      return this.captureException({
        error: new Error(message),
        category: input.category ?? 'unknown',
        severity: input.severity ?? 'operational',
        component: input.component,
        tags: input.tags,
        expected: input.expected,
      });
    },

    getBufferedEvents() {
      return [...buffer];
    },

    clearBuffer() {
      buffer.length = 0;
      recentFingerprints.clear();
    },
  };
}
