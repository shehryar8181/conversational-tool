import { getObservabilityContext } from './context.js';
import { redactFields, type JsonLike } from './redact.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogFields {
  readonly [key: string]: string | number | boolean | null | undefined;
}

export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
  /** Optional structured child logger; implementations may ignore bindings. */
  child?(bindings: LogFields): Logger;
}

export interface CreateLoggerOptions {
  readonly serviceName: string;
  readonly environment?: string;
  readonly minLevel?: LogLevel;
  readonly component?: string;
}

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function shouldLog(minLevel: LogLevel, level: LogLevel): boolean {
  return LEVEL_ORDER[level] >= LEVEL_ORDER[minLevel];
}

function safeSerialize(payload: Record<string, unknown>): string {
  try {
    return JSON.stringify(payload);
  } catch {
    return JSON.stringify({
      level: 'error',
      message: 'log-serialization-failed',
      service: 'telemetry',
    });
  }
}

/**
 * Canonical structured console logger (M51).
 * Fields are redacted centrally. Correlation ID is attached from ALS when present.
 */
export function createConsoleLogger(
  serviceNameOrOptions: string | CreateLoggerOptions,
): Logger {
  const options: CreateLoggerOptions =
    typeof serviceNameOrOptions === 'string'
      ? { serviceName: serviceNameOrOptions }
      : serviceNameOrOptions;

  const minLevel = options.minLevel ?? 'debug';
  const baseBindings: LogFields = {
    ...(options.component ? { component: options.component } : {}),
  };

  const write = (level: LogLevel, message: string, fields?: LogFields): void => {
    if (!shouldLog(minLevel, level)) {
      return;
    }
    try {
      const ctx = getObservabilityContext();
      const redacted = redactFields({
        ...baseBindings,
        ...fields,
      });
      const payload: Record<string, unknown> = {
        level,
        service: options.serviceName,
        message,
        ts: new Date().toISOString(),
        ...(options.environment ? { environment: options.environment } : {}),
        ...(ctx?.correlationId ? { correlationId: ctx.correlationId } : {}),
        ...(ctx?.jobName ? { jobName: ctx.jobName } : {}),
        ...(ctx?.jobId ? { jobId: ctx.jobId } : {}),
        ...(ctx?.routeTemplate ? { routeTemplate: ctx.routeTemplate } : {}),
        ...(ctx?.traceId ? { traceId: ctx.traceId } : {}),
        ...(ctx?.spanId ? { spanId: ctx.spanId } : {}),
        ...redacted,
      };
      // eslint-disable-next-line no-console -- intentional diagnostic logging boundary
      console[level === 'debug' ? 'log' : level](safeSerialize(payload));
    } catch {
      // Logging must never throw into application code.
      try {
        // eslint-disable-next-line no-console -- last-resort diagnostic
        console.error(
          JSON.stringify({
            level: 'error',
            service: options.serviceName,
            message: 'logger-write-failed',
          }),
        );
      } catch {
        // Swallow completely.
      }
    }
  };

  const logger: Logger = {
    debug: (message, fields) => write('debug', message, fields),
    info: (message, fields) => write('info', message, fields),
    warn: (message, fields) => write('warn', message, fields),
    error: (message, fields) => write('error', message, fields),
    child(bindings) {
      return createConsoleLogger({
        ...options,
        component:
          typeof bindings.component === 'string' ? bindings.component : options.component,
      });
    },
  };

  return logger;
}

/** Allowlisted safe fields for unexpected-error diagnostics. */
export function toSafeErrorFields(error: unknown): LogFields {
  if (!(error instanceof Error)) {
    return { errorType: typeof error };
  }
  return {
    errorName: error.name,
    errorMessage: error.message.slice(0, 200),
  };
}

export type { JsonLike };
