/**
 * In-process operational metrics (M51).
 * Distinct from M37 AI usage metering and M52 product analytics.
 * Labels must be controlled / low-cardinality.
 */

const MAX_LABEL_KEYS = 6;
const MAX_LABEL_VALUE = 64;
const MAX_SERIES = 2_000;

export type MetricLabels = Readonly<Record<string, string>>;

export interface CounterSnapshot {
  readonly name: string;
  readonly labels: MetricLabels;
  readonly value: number;
}

export interface HistogramSnapshot {
  readonly name: string;
  readonly labels: MetricLabels;
  readonly count: number;
  readonly sumMs: number;
  readonly minMs: number;
  readonly maxMs: number;
}

export interface GaugeSnapshot {
  readonly name: string;
  readonly labels: MetricLabels;
  readonly value: number;
}

export interface MetricsSnapshot {
  readonly counters: readonly CounterSnapshot[];
  readonly histograms: readonly HistogramSnapshot[];
  readonly gauges: readonly GaugeSnapshot[];
}

function normalizeLabels(labels?: MetricLabels): MetricLabels {
  if (!labels) {
    return {};
  }
  const out: Record<string, string> = {};
  let count = 0;
  for (const [key, value] of Object.entries(labels)) {
    if (count >= MAX_LABEL_KEYS) {
      break;
    }
    if (!/^[a-z][a-z0-9_]*$/i.test(key)) {
      continue;
    }
    // Reject high-cardinality / sensitive label values.
    if (
      /@/.test(value) ||
      /https?:\/\//i.test(value) ||
      value.length > MAX_LABEL_VALUE ||
      /[?#&=]/.test(value)
    ) {
      continue;
    }
    out[key] = value.slice(0, MAX_LABEL_VALUE);
    count += 1;
  }
  return out;
}

function seriesKey(name: string, labels: MetricLabels): string {
  const parts = Object.entries(labels)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`);
  return `${name}|${parts.join(',')}`;
}

export interface OperationalMetrics {
  incrementCounter(name: string, labels?: MetricLabels, delta?: number): void;
  observeDurationMs(name: string, durationMs: number, labels?: MetricLabels): void;
  setGauge(name: string, value: number, labels?: MetricLabels): void;
  snapshot(): MetricsSnapshot;
  reset(): void;
}

/**
 * Create a bounded in-memory metrics registry.
 * Failures in recording are swallowed — metrics must not break requests.
 */
export function createOperationalMetrics(): OperationalMetrics {
  const counters = new Map<string, { name: string; labels: MetricLabels; value: number }>();
  const histograms = new Map<
    string,
    { name: string; labels: MetricLabels; count: number; sumMs: number; minMs: number; maxMs: number }
  >();
  const gauges = new Map<string, { name: string; labels: MetricLabels; value: number }>();

  const ensureCapacity = (): boolean =>
    counters.size + histograms.size + gauges.size < MAX_SERIES;

  return {
    incrementCounter(name, labels, delta = 1) {
      try {
        if (!/^[a-z][a-z0-9_.]*$/i.test(name) || !Number.isFinite(delta)) {
          return;
        }
        const normalized = normalizeLabels(labels);
        const key = seriesKey(name, normalized);
        const existing = counters.get(key);
        if (existing) {
          existing.value += delta;
          return;
        }
        if (!ensureCapacity()) {
          return;
        }
        counters.set(key, { name, labels: normalized, value: delta });
      } catch {
        // ignore
      }
    },

    observeDurationMs(name, durationMs, labels) {
      try {
        if (!/^[a-z][a-z0-9_.]*$/i.test(name) || !Number.isFinite(durationMs) || durationMs < 0) {
          return;
        }
        const normalized = normalizeLabels(labels);
        const key = seriesKey(name, normalized);
        const existing = histograms.get(key);
        if (existing) {
          existing.count += 1;
          existing.sumMs += durationMs;
          existing.minMs = Math.min(existing.minMs, durationMs);
          existing.maxMs = Math.max(existing.maxMs, durationMs);
          return;
        }
        if (!ensureCapacity()) {
          return;
        }
        histograms.set(key, {
          name,
          labels: normalized,
          count: 1,
          sumMs: durationMs,
          minMs: durationMs,
          maxMs: durationMs,
        });
      } catch {
        // ignore
      }
    },

    setGauge(name, value, labels) {
      try {
        if (!/^[a-z][a-z0-9_.]*$/i.test(name) || !Number.isFinite(value)) {
          return;
        }
        const normalized = normalizeLabels(labels);
        const key = seriesKey(name, normalized);
        if (!gauges.has(key) && !ensureCapacity()) {
          return;
        }
        gauges.set(key, { name, labels: normalized, value });
      } catch {
        // ignore
      }
    },

    snapshot() {
      return {
        counters: [...counters.values()].map((c) => ({ ...c })),
        histograms: [...histograms.values()].map((h) => ({ ...h })),
        gauges: [...gauges.values()].map((g) => ({ ...g })),
      };
    },

    reset() {
      counters.clear();
      histograms.clear();
      gauges.clear();
    },
  };
}

/** Shared process-local registry for the current Node process. */
let sharedMetrics: OperationalMetrics | undefined;

export function getSharedMetrics(): OperationalMetrics {
  if (!sharedMetrics) {
    sharedMetrics = createOperationalMetrics();
  }
  return sharedMetrics;
}

export function resetSharedMetricsForTests(): void {
  sharedMetrics = createOperationalMetrics();
}
