# Four Golden Signals

This document describes the implemented latency, traffic, errors and saturation
instrumentation for Nexus Pay, complementing the [SLO/SLI definitions](./SLO-SLI.md).

## A. Latency

Measured boundaries: `api`, `database`, `raftline`, `external`, `ai`, `queue`,
`webhook`.

- Emitted metric: `nexus_pay_latency_<boundary>_duration_ms` (histogram with
  buckets `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 25, 50, 100]`
  milliseconds).
- Outcomes: `ok`, `error`, `timeout` — latency is recorded per outcome so p99
  can be analysed separately for failures vs. successes.
- Helpers: `recordLatency`, `timeBoundary`, `recordBoundaryCall`.
- Timeout detection is heuristic (error name/message containing
  `DeadlineExceededError`, `TimeoutError`, `timeout`, `deadline`, `aborted`).

The in-process histogram exposes bucketed observations (bucket counts, sum,
count) through `metricsSnapshot()`, which can be used to derive approximate
percentiles. Averages are never used as the latency signal.

## B. Traffic

Counters:

- `nexus_pay_traffic_requests_total` — labelled by `boundary`, optional
  `method`, `route`, `operation`, `status`. `route` uses low-cardinality route
  patterns, not raw identifiers.
- `nexus_pay_traffic_payment_operations_total` — labelled by `operation`,
  `status`.
- `nexus_pay_traffic_webhook_arrivals_total` — labelled by `eventType`, `source`.
- `nexus_pay_traffic_jobs_created_total` — labelled by `jobType`, `queue`.

High-cardinality personal identifiers (raw user IDs, payment IDs, phone numbers,
emails) are never used as metric labels.

## C. Errors

Counters:

- `nexus_pay_errors_total` — labelled by `boundary`, `category`,
  optional `status_code`. Categories include `business_rejection`,
  `validation_failure`, `database_failure`, `database_timeout`,
  `raftline_failure`, `external_provider_error`, `webhook_signature_failure`,
  `job_failure`, `retry_exhausted`, `circuit_breaker_open`,
  `reconciliation_required`.
- `nexus_pay_errors_circuit_breaker_open_total` — labelled by `dependency`.
- `nexus_pay_errors_retry_exhausted_total` — labelled by `dependency`.

Business rejections (for example insufficient funds) are categorised as
`business_rejection` and are excluded from infrastructure-outage error budgets.

## D. Saturation

Gauges / counters / histograms:

- `nexus_pay_saturation_gauge` — resource (`db_pool`, `worker`, `queue`,
  `rate_limit`) with optional `pool` / `queue`.
- `nexus_pay_saturation_db_pool_acquisition_duration_ms` — histogram of
  connection acquisition wait time.
- `nexus_pay_saturation_rate_limit_rejections_total` — by scope (`user`,
  `merchant`, `global`).
- `nexus_pay_saturation_queue_oldest_job_age_ms` — gauge of oldest queued job
  age.
- `nexus_pay_saturation_queue_depth_gauge` — gauge of queue depth.

Cache metrics were intentionally not added because no cache infrastructure
exists in the current deployment.

## Metric inventory

| Signal | Metric | Labels / type |
| --- | --- | --- |
| Latency | `nexus_pay_latency_<boundary>_duration_ms` | boundary, outcome |
| Traffic | `nexus_pay_traffic_requests_total` | boundary, method, route, operation, status |
| Traffic | `nexus_pay_traffic_payment_operations_total` | operation, status |
| Traffic | `nexus_pay_traffic_webhook_arrivals_total` | eventType, source |
| Traffic | `nexus_pay_traffic_jobs_created_total` | jobType, queue |
| Errors | `nexus_pay_errors_total` | boundary, category, status_code |
| Errors | `nexus_pay_errors_circuit_breaker_open_total` | dependency |
| Errors | `nexus_pay_errors_retry_exhausted_total` | dependency |
| Saturation | `nexus_pay_saturation_gauge` | resource, pool, queue |
| Saturation | `nexus_pay_saturation_db_pool_acquisition_duration_ms` | histogram |
| Saturation | `nexus_pay_saturation_rate_limit_rejections_total` | scope |
| Saturation | `nexus_pay_saturation_queue_oldest_job_age_ms` | queue |
| Saturation | `nexus_pay_saturation_queue_depth_gauge` | queue |

Metric names and label sets are owned by `apps/web/lib/observability/golden-signals.ts`
and the shared registry in `apps/web/lib/resilience/metrics.ts`; any new signal
must follow the `nexus_pay_<signal>_<boundary>_<aspect>` convention and must not
introduce unbounded cardinality.

## Coverage status

- Implemented and unit-tested: latency, traffic, errors and saturation emitters
  across all instrumented boundaries.
- Reused from the reliability phase: idempotency, provider-abort, webhook
  out-of-order and shutdown-hook counters surfaced through the reliability view.
- Integration into every existing route/worker call site is incremental; the
  emitters are the canonical integration point and are covered by unit tests.
