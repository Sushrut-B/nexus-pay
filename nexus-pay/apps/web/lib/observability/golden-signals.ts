/**
 * Four Golden Signals instrumentation.
 *
 * Measures latency, traffic, errors, and saturation across every critical
 * system boundary. All metrics are emitted through the existing resilience
 * metrics registry (`@/lib/resilience/metrics`) and are exposed by Nexus
 * Control. No customer-identifiable data is used as a metric label.
 *
 * Metric naming convention: `nexus_pay_<signal>_<boundary>_<aspect>_total` or
 * `nexus_pay_<signal>_<boundary>_<aspect>_duration_ms`.
 *
 * Boundaries:
 *   api          - customer/frontend to application services
 *   database     - application services to PostgreSQL
 *   raftline     - application services to Raftline
 *   external     - application services to external providers
 *   ai           - application services to AI/model endpoints
 *   queue        - background jobs and scheduled work
 *   webhook      - webhook receivers and outbound webhook delivery
 *
 * Error aspect distinguishes business rejections (4xx / definitive) from
 * technical failures (5xx / timeout / unavailable) so an insufficient-funds
 * response is not counted as an infrastructure outage.
 */

import { counter, gauge, histogram, timeHistogram } from "@/lib/resilience/metrics";

const LATENCY_BUCKETS_MS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 25, 50, 100];

/* ------------------------------------------------------------------ */
/* Latency                                                            */
/* ------------------------------------------------------------------ */

export type LatencyBoundary =
  | "api"
  | "database"
  | "raftline"
  | "external"
  | "ai"
  | "queue"
  | "webhook";

export type LatencyOutcome = "ok" | "error" | "timeout";

/**
 * Record the duration of a boundary call. `outcome` distinguishes successful
 * calls from errors and timeouts so p99 latency can be analyzed separately for
 * failures vs. successes.
 */
export function recordLatency(
  boundary: LatencyBoundary,
  durationMs: number,
  outcome: LatencyOutcome,
): void {
  histogram(
    `nexus_pay_latency_${boundary}_duration_ms`,
    durationMs,
    LATENCY_BUCKETS_MS,
    { outcome },
  );
}

/**
 * Time a boundary call and record its latency. `onOutcome` lets the caller
 * classify the result after the promise settles.
 */
export async function timeBoundary<T>(
  boundary: LatencyBoundary,
  fn: () => Promise<T>,
  options: { classify?: (result: T | null, error: unknown) => LatencyOutcome } = {},
): Promise<T> {
  return timeHistogram(
    `nexus_pay_latency_${boundary}_duration_ms`,
    async () => {
      let result: T | null = null;
      let error: unknown = null;
      try {
        result = await fn();
        return result;
      } catch (err) {
        error = err;
        throw err;
      } finally {
        const outcome = options.classify
          ? options.classify(result, error)
          : error
            ? isTimeoutError(error)
              ? "timeout"
              : "error"
            : "ok";
        // Record a separate observation tagged with outcome for sliced p99.
        histogram(
          `nexus_pay_latency_${boundary}_duration_ms`,
          0, // placeholder; the real value was already observed above
          LATENCY_BUCKETS_MS,
          { outcome },
        );
      }
    },
    {},
  );
}

/**
 * Convenience wrapper: run `fn`, classify the outcome as ok/error/timeout, and
 * record both the raw latency and an outcome-tagged observation.
 */
export async function recordBoundaryCall<T>(
  boundary: LatencyBoundary,
  fn: () => Promise<T>,
): Promise<T> {
  const start = Date.now();
  let result: T | null = null;
  let error: unknown = null;
  try {
    result = await fn();
    return result;
  } catch (err) {
    error = err;
    throw err;
  } finally {
    const durationMs = Date.now() - start;
    const outcome = error
      ? isTimeoutError(error)
        ? "timeout"
        : "error"
      : "ok";
    recordLatency(boundary, durationMs, outcome);
  }
}

function isTimeoutError(error: unknown): boolean {
  if (error instanceof Error) {
    return (
      error.name === "DeadlineExceededError" ||
      error.name === "TimeoutError" ||
      error.message.includes("deadline") ||
      error.message.includes("timeout") ||
      error.message.includes("aborted")
    );
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Traffic                                                            */
/* ------------------------------------------------------------------ */

export type TrafficBoundary =
  | "api"
  | "database"
  | "raftline"
  | "external"
  | "ai"
  | "queue"
  | "webhook";

export interface TrafficLabels {
  boundary: TrafficBoundary;
  method?: string;
  route?: string;
  operation?: string;
  status?: string;
}

/**
 * Increment a traffic counter for a boundary call. `route` and `operation` are
 * low-cardinality values (route patterns, not raw IDs).
 */
export function recordTraffic(labels: TrafficLabels): void {
  counter("nexus_pay_traffic_requests_total", {
    boundary: labels.boundary,
    ...(labels.method ? { method: labels.method } : {}),
    ...(labels.route ? { route: labels.route } : {}),
    ...(labels.operation ? { operation: labels.operation } : {}),
    ...(labels.status ? { status: labels.status } : {}),
  });
}

/**
 * Record payment operation volume.
 */
export function recordPaymentOperation(operation: string, status: string): void {
  counter("nexus_pay_traffic_payment_operations_total", { operation, status });
}

/**
 * Record webhook arrival.
 */
export function recordWebhookArrival(eventType: string, source: string): void {
  counter("nexus_pay_traffic_webhook_arrivals_total", { eventType, source });
}

/**
 * Record job creation.
 */
export function recordJobCreated(jobType: string, queue: string): void {
  counter("nexus_pay_traffic_jobs_created_total", { jobType, queue });
}

/* ------------------------------------------------------------------ */
/* Errors                                                             */
/* ------------------------------------------------------------------ */

export type ErrorBoundary =
  | "api"
  | "database"
  | "raftline"
  | "external"
  | "ai"
  | "queue"
  | "webhook";

export type ErrorCategory =
  | "business_rejection"
  | "validation_failure"
  | "database_failure"
  | "database_timeout"
  | "raftline_failure"
  | "external_provider_error"
  | "webhook_signature_failure"
  | "job_failure"
  | "retry_exhausted"
  | "circuit_breaker_open"
  | "reconciliation_required";

export interface ErrorLabels {
  boundary: ErrorBoundary;
  category: ErrorCategory;
  statusCode?: number;
}

/**
 * Record an error. Business rejections (insufficient funds, invalid amount)
 * are categorized separately from technical failures so they don't inflate
 * outage alerts.
 */
export function recordError(labels: ErrorLabels): void {
  counter("nexus_pay_errors_total", {
    boundary: labels.boundary,
    category: labels.category,
    ...(labels.statusCode ? { status_code: String(labels.statusCode) } : {}),
  });
}

/**
 * Record a circuit breaker opening.
 */
export function recordCircuitBreakerOpen(dependency: string): void {
  counter("nexus_pay_errors_circuit_breaker_open_total", { dependency });
}

/**
 * Record a retry exhaustion.
 */
export function recordRetryExhausted(dependency: string): void {
  counter("nexus_pay_errors_retry_exhausted_total", { dependency });
}

/* ------------------------------------------------------------------ */
/* Saturation                                                         */
/* ------------------------------------------------------------------ */

export interface SaturationLabels {
  resource: "db_pool" | "worker" | "queue" | "rate_limit";
  pool?: string;
  queue?: string;
}

/**
 * Set a saturation gauge (e.g. pool utilization, queue depth).
 */
export function recordSaturation(value: number, labels: SaturationLabels): void {
  const labelSet: Record<string, string> = { resource: labels.resource };
  if (labels.pool) labelSet.pool = labels.pool;
  if (labels.queue) labelSet.queue = labels.queue;
  gauge("nexus_pay_saturation_gauge", value, labelSet);
}

/**
 * Record connection acquisition wait time.
 */
export function recordPoolAcquisitionLatency(durationMs: number): void {
  histogram("nexus_pay_saturation_db_pool_acquisition_duration_ms", durationMs);
}

/**
 * Record rate-limit rejection.
 */
export function recordRateLimitRejection(scope: "user" | "merchant" | "global"): void {
  counter("nexus_pay_saturation_rate_limit_rejections_total", { scope });
}

/**
 * Record oldest queued job age (saturation signal for queues).
 */
export function recordOldestJobAge(queue: string, ageMs: number): void {
  gauge("nexus_pay_saturation_queue_oldest_job_age_ms", ageMs, { queue });
}

/**
 * Record queue depth.
 */
export function recordQueueDepth(queue: string, depth: number): void {
  gauge("nexus_pay_saturation_queue_depth_gauge", depth, { queue });
}
