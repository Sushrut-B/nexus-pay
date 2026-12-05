/**
 * In-process metrics registry.
 *
 * Counters, gauges and histograms are aggregated in memory and exposed through
 * `metricsSnapshot()` for Nexus Control and health endpoints. Values are
 * process-local and reset on restart; they are operational telemetry, not
 * durable audit records. No customer-identifiable or sensitive data is
 * recorded as labels.
 */

type Labels = Record<string, string>;

interface CounterState { value: number; labels: Labels }
interface GaugeState { value: number; labels: Labels }
interface HistogramState { buckets: Array<{ le: number; count: number }>; sum: number; count: number; labels: Labels }

const counters = new Map<string, CounterState>();
const gauges = new Map<string, GaugeState>();
const histograms = new Map<string, HistogramState>();

export interface CounterObservation { name: string; value: number; labels: Labels }
export interface GaugeObservation { name: string; value: number; labels: Labels }
export interface HistogramObservation { name: string; buckets: Array<{ le: number; count: number }>; sum: number; count: number; labels: Labels }

export interface MetricsSnapshot {
  counters: CounterObservation[];
  gauges: GaugeObservation[];
  histograms: HistogramObservation[];
  generatedAt: number;
}

/** Increment a counter. */
export function counter(name: string, labels: Labels = {}): void {
  const key = JSON.stringify({ name, labels });
  const existing = counters.get(key);
  if (existing) {
    existing.value += 1;
  } else {
    counters.set(key, { value: 1, labels: { ...labels } });
  }
}

/** Set a gauge. */
export function gauge(name: string, value: number, labels: Labels = {}): void {
  gauges.set(JSON.stringify({ name, labels }), { value, labels: { ...labels } });
}

/** Observe a value in a histogram. `buckets` are upper bounds. */
export function histogram(name: string, value: number, buckets: number[] = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10], labels: Labels = {}): void {
  const key = JSON.stringify({ name, labels });
  let state = histograms.get(key);
  if (!state) {
    state = { buckets: buckets.slice().sort((a, b) => a - b).map((le) => ({ le, count: 0 })), sum: 0, count: 0, labels: { ...labels } };
    histograms.set(key, state);
  }
  state.sum += value;
  state.count += 1;
  for (const bucket of state.buckets) {
    if (value <= bucket.le) bucket.count += 1;
  }
}

/** Time a function and record a histogram observation. */
export async function timeHistogram<T>(name: string, fn: () => Promise<T>, labels: Labels = {}): Promise<T> {
  const start = process.hrtime.bigint();
  try {
    return await fn();
  } finally {
    const end = process.hrtime.bigint();
    const ms = Number(end - start) / 1_000_000;
    histogram(name, ms, [], labels);
  }
}

/** Export everything for scraping by Nexus Control / health endpoints. */
export function metricsSnapshot(): MetricsSnapshot {
  return {
    counters: [...counters.entries()].map(([key, state]) => {
      const parsed = JSON.parse(key) as { name: string; labels: Labels };
      return { name: parsed.name, value: state.value, labels: state.labels };
    }),
    gauges: [...gauges.entries()].map(([key, state]) => {
      const parsed = JSON.parse(key) as { name: string; labels: Labels };
      return { name: parsed.name, value: state.value, labels: state.labels };
    }),
    histograms: [...histograms.entries()].map(([key, state]) => {
      const parsed = JSON.parse(key) as { name: string; labels: Labels };
      return { name: parsed.name, buckets: state.buckets, sum: state.sum, count: state.count, labels: state.labels };
    }),
    generatedAt: Date.now(),
  };
}

export function resetMetricsForTesting(): void {
  counters.clear();
  gauges.clear();
  histograms.clear();
}
