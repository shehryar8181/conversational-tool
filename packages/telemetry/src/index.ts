export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogFields {
  readonly [key: string]: string | number | boolean | null | undefined;
}

export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
}

/**
 * Lightweight console logger for local foundation use.
 * Production observability integrations arrive in later milestones.
 */
export function createConsoleLogger(serviceName: string): Logger {
  const write = (level: LogLevel, message: string, fields?: LogFields): void => {
    const payload = {
      level,
      service: serviceName,
      message,
      ...fields,
    };
    // eslint-disable-next-line no-console -- intentional diagnostic logging boundary
    console[level === 'debug' ? 'log' : level](JSON.stringify(payload));
  };

  return {
    debug: (message, fields) => write('debug', message, fields),
    info: (message, fields) => write('info', message, fields),
    warn: (message, fields) => write('warn', message, fields),
    error: (message, fields) => write('error', message, fields),
  };
}

export {
  emitQueueTelemetry,
  registerQueueTelemetryHook,
  type QueueJobFinalState,
  type QueueTelemetryEvent,
  type QueueTelemetryHook,
} from './queue-telemetry.js';
