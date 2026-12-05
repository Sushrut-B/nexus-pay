# Low-level design — logging, metrics, tracing and propagation

This document describes the implemented low-level behaviour of the
observability phase. It complements the [HLD](./HLD.md) and the
[Golden Signals](./GOLDEN-SIGNALS.md) documentation.

## Structured logging

Implementation: `apps/web/lib/resilience/logger.ts` (reused from the
reliability phase) plus `apps/web/lib/api/logger.ts` (API error emission).

- `log(level, message, context)` emits a single-line JSON object with
  `level`, `message`, `ts`, and the supplied context fields (for example
  `requestId`, `jobId`, `operation`, `dependency`, `userId`, `merchantId`,
  `idempotencyKey`).
- Levels used: `debug`, `info`, `warn`, `error`, `fatal`. The shared logger maps
  `error`/`fatal` to `console.error` and everything else to `console.log`.
- Redaction: `redact(value)` recursively redacts values whose keys match
  sensitive patterns (password, secret, token, otp, recovery, card, CVV, PIN,
  authorization, credential, or keys ending in `token`/`secret`). Redaction is
  applied to the whole emitted entry.
- API errors: `logApiError(requestId, error, context?)` emits a structured
  `api_error` entry carrying `requestId`, `errorName`, `errorMessage` and
  optional `errorCode`, `category`, `status`, `operation`, `boundary`.
- Audit write failures: emitted as structured entries via the shared logger
  (level `error`, message `audit_write_failed`).

Not every existing log call site was migrated in this phase; the shared logger
is the single integration point for further migration.

## Metrics registry

Implementation: `apps/web/lib/resilience/metrics.ts`.

- `counter(name, labels)`, `gauge(name, value, labels)`, `histogram(name, value, buckets, labels)`, `timeHistogram(name, fn, labels)`.
- `metricsSnapshot()` exposes counters, gauges and histograms for Nexus Control
  and health endpoints.
- `resetMetricsForTesting()` clears in-process state.

Naming convention used by the observability phase:
`nexus_pay_<signal>_<boundary>_<aspect>_total` or
`nexus_pay_<signal>_<boundary>_<aspect>_duration_ms`.

## Distributed tracing

Implementation: `apps/web/lib/observability/tracing.ts`.

- Context store: `AsyncLocalStorage<SpanContext | undefined>`.
- Context shape: `traceId` (32 lowercase hex chars), `spanId` (16 lowercase hex
  chars), `parentSpanId` (`string | null`), `sampled` (boolean).
- Headers: `x-trace-id`, `x-span-id`, `x-parent-span-id`.
- Extraction: `extractTraceContext(headers)` validates hex formats and returns
  `undefined` for missing/invalid contexts, so untrusted headers cannot inject
  arbitrary identity.
- Injection: `injectTraceContext(headers)` writes the current context into a
  mutable headers record for outgoing calls.
- Spans: `startSpan({ name, parent?, attributes? })`, `endSpan(spanId, { status, error, attributes })`, `runWithSpan(name, fn, { parent?, attributes? })`.
- Queries: `getSpans()`, `getSpansForTrace(traceId)`, `clearSpansForTesting()`.
- Store bound: maximum 10,000 spans; oldest ended span is evicted when full.

Async propagation: `withTraceContext(context, fn)` / `runWithSpan` run the
operation inside the ALS context so async continuations inherit the trace. Job
workers must wrap execution with `runWithSpan` (or `withTraceContext`) so the
original correlation ID survives the queue boundary.

## Golden-signal emitters

Implementation: `apps/web/lib/observability/golden-signals.ts`.

- Latency: `recordLatency(boundary, durationMs, outcome)`, `timeBoundary(boundary, fn, { classify })`, `recordBoundaryCall(boundary, fn)`.
- Traffic: `recordTraffic(labels)`, `recordPaymentOperation(operation, status)`, `recordWebhookArrival(eventType, source)`, `recordJobCreated(jobType, queue)`.
- Errors: `recordError(labels)`, `recordCircuitBreakerOpen(dependency)`, `recordRetryExhausted(dependency)`.
- Saturation: `recordSaturation(value, labels)`, `recordPoolAcquisitionLatency(durationMs)`, `recordRateLimitRejection(scope)`, `recordOldestJobAge(queue, ageMs)`, `recordQueueDepth(queue, depth)`.

Callers are expected to pass outcome classifiers that distinguish `ok`,
`error` and `timeout` (or rely on the built-in timeout detection) so latency
percentiles can be analysed per outcome.

## Error taxonomy alignment

Golden-signal error categories:

`business_rejection`, `validation_failure`, `database_failure`, `database_timeout`,
`raftline_failure`, `external_provider_error`, `webhook_signature_failure`,
`job_failure`, `retry_exhausted`, `circuit_breaker_open`, `reconciliation_required`.

Infrastructure alerts must not fire for `business_rejection` outcomes.

## Observability endpoint contract

`GET /api/control/observability` (route handler
`apps/web/app/control/observability/route.ts`) composes:

- service health / reliability view (`getReliabilityView`),
- active alerts (`listAlerts`),
- SLO snapshot (`buildSLOSnapshot`),
- alert rules catalog (`listAlertRules`),
- spans (`getSpans`),
- metrics snapshot (`metricsSnapshot`),
- circuit breakers (`listCircuitBreakers`),
- idempotency metrics / queues / financial view,
- an audit record of the operator's own `OBSERVABILITY_VIEW` action.
