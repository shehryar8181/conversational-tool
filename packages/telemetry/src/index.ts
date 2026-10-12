/**
 * @project/telemetry — application observability foundation (M51).
 *
 * Provides structured logging, privacy-aware redaction, local error capture,
 * in-process operational metrics, lightweight local tracing, and queue hooks.
 * Remote error reporting is optional and disabled by default.
 *
 * Serialization format: one JSON object per line on stdout/stderr via console.
 * Safe fields: level, service, message, ts, environment, correlationId, jobName,
 * jobId, routeTemplate, traceId, spanId, plus allowlisted scalar fields after redaction.
 */

export type { LogLevel, LogFields, Logger, CreateLoggerOptions } from './logger.js';
export { createConsoleLogger, toSafeErrorFields } from './logger.js';

export {
  createCorrelationId,
  sanitizeCorrelationId,
  getObservabilityContext,
  getCorrelationId,
  runWithObservabilityContext,
  runWithObservabilityContextAsync,
  enterObservabilityContext,
  bindObservabilityContext,
  type ObservabilityContext,
} from './context.js';

export {
  redactValue,
  redactString,
  redactUrl,
  redactFields,
  sanitizeErrorMessage,
  isSensitiveKey,
  REDACTION_PLACEHOLDER,
  type JsonLike,
} from './redact.js';

export {
  createErrorReporter,
  type ErrorReporter,
  type ErrorReporterOptions,
  type CapturedErrorEvent,
  type CaptureErrorInput,
  type ErrorCategory,
  type ErrorSeverity,
} from './error-reporter.js';

export {
  createOperationalMetrics,
  getSharedMetrics,
  resetSharedMetricsForTests,
  type OperationalMetrics,
  type MetricsSnapshot,
  type MetricLabels,
  type CounterSnapshot,
  type HistogramSnapshot,
  type GaugeSnapshot,
} from './metrics.js';

export {
  startSpan,
  withSpan,
  registerSpanExporter,
  getLocalSpans,
  clearLocalSpans,
  type ActiveSpan,
  type SpanRecord,
  type SpanStatus,
  type SpanAttributes,
  type SpanExporter,
} from './tracing.js';

export {
  emitQueueTelemetry,
  registerQueueTelemetryHook,
  type QueueJobFinalState,
  type QueueTelemetryEvent,
  type QueueTelemetryHook,
} from './queue-telemetry.js';
