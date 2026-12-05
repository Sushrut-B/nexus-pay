# High-level design — observability, alerting and auditability

This document is the architecture-level design for the Nexus Pay observability
engineering phase. It complements:

- [Reliability engineering](../reliability/README.md) — failure boundaries,
  timeouts, idempotency, backpressure, retries and recovery.
- [Data integrity](../data-integrity/README.md) — schema contracts, safe
  migrations, transactional correctness and authoritative-state rules.

## Scope

This phase makes every important request, payment operation, background job,
webhook, database interaction and Raftline communication observable and
traceable. It adds **no product features** and does not change the financial
architecture. It introduces:

- Structured JSON logging with correlation and trace identifiers.
- Distributed tracing with context propagation across synchronous and
  asynchronous boundaries.
- Four Golden Signals (latency, traffic, errors, saturation) instrumentation.
- Service-level indicators and objectives with error budgets.
- Actionable alerting with severity, ownership and runbooks.
- Durable audit-event recording for security-relevant actions.
- A Nexus Control observability section backed by real telemetry.

## Objectives

1. Engineers must be able to investigate failures using reliable evidence
   (logs, metrics, traces, audit records) rather than guessing from scattered
   logs.
2. A single customer operation must be traceable end to end, including async
   boundaries.
3. Telemetry must never become a new failure domain: observability must degrade
   gracefully and never block financial operations.
4. Audit records must be durable, append-only and access-controlled;
   operational logs may be sampled, audit records may not.

## Architecture

The phase introduces a lightweight, in-process-first observability stack and
reuses the existing resilience primitives:

| Concern | Implementation | Owner |
| --- | --- | --- |
| Logs | `apps/web/lib/resilience/logger.ts` — structured JSON, redaction, correlation IDs | Reliability phase (reused) |
| Metrics | `apps/web/lib/resilience/metrics.ts` — counters, gauges, histograms | Reliability phase (reused) |
| Traces | `apps/web/lib/observability/tracing.ts` — AsyncLocalStorage context + span store | Observability phase (new) |
| Golden signals | `apps/web/lib/observability/golden-signals.ts` — latency/traffic/errors/saturation emitters | Observability phase (new) |
| SLIs/SLOs | `apps/web/lib/observability/slo.ts` — SLI definitions, error budgets, burn-rate alerts | Observability phase (new) |
| Alerts | `apps/web/lib/observability/alerting.ts` — alert rules, durable alert store integration | Observability phase (new) |
| Audit | `apps/web/lib/observability/audit.ts` — business audit wrappers over the append-only admin audit log | Observability phase (new) |
| Nexus Control | `apps/web/app/control/observability/route.ts` — observability view over live telemetry | Observability phase (new) |

### End-to-end request trace flow

```mermaid
flowchart LR
  FE[Frontend / API gateway] -->|x-trace-id / x-span-id| SVC[API service]
  SVC -->|x-trace-id injected| DB[(PostgreSQL)]
  SVC -->|x-trace-id injected| RAF[Raftline cluster]
  SVC -->|x-trace-id injected| EXT[External providers]
  SVC --> AI[AI / model endpoints]
  SVC -->|x-trace-id injected| Q[(Background queue / worker)]
  Q --> DB
  SVC --> AUD[(adminAuditLog append-only)]
```

A single payment investigation should be followable as:

```
Payment Request → Payment Intent → Raftline Settlement → Database State Update → Notification Job
```

If settlement succeeds but notification delivery fails, the trace must show the
independent outcomes.

### Async job correlation propagation

Trace context is held in an `AsyncLocalStorage` store and entered through
`withTraceContext` / `runWithSpan`. A worker that receives a queued job wraps
execution in `runWithSpan`, preserving the originating correlation ID via the
job metadata / injected headers. A worker must not assume async work shares an
in-memory execution context with the producer.

### Observability data pipeline

```mermaid
flowchart TB
  REQ[Requests / jobs / webhooks] --> TR[Tracing: spans + trace context]
  REQ --> GS[Golden signals: latency, traffic, errors, saturation]
  REQ --> LOG[Structured JSON logs + redaction]
  AUD[Security / financial audit writes] --> AUDT[(adminAuditLog)]
  TR --> CTRL[Nexus Control /control/observability]
  GS --> CTRL
  LOG --> CTRL
  CTRL --> OPS[Operators: alerts, runbooks, investigation]
```

### Alert escalation lifecycle

```mermaid
flowchart LR
  T[Trigger condition met] --> R[recordAlert creates OPEN incident keyed by groupKey]
  R --> A[Operator acknowledges]
  A --> RES[resolveAlert / auto-resolution]
  RES --> T2[Condition clears]
```

### Audit-event recording

```mermaid
flowchart LR
  OP[Business operation] --> WRAP[Audit wrapper e.g. auditPaymentTransition]
  WRAP --> TRACE[Attach trace context + redact metadata]
  TRACE --> WRITE[(adminAuditLog append-only)]
  WRITE --> READ[Audit explorer / Nexus Control]
```

### Nexus Control observability architecture

See [Nexus Control observability endpoint](../control/observability/route.ts)
and the [observability README](./README.md).

## Instrumentation boundaries

| Boundary | Latency | Traffic | Errors | Saturation |
| --- | --- | --- | --- | --- |
| `api` (frontend → API service) | `nexus_pay_latency_api_duration_ms` | `nexus_pay_traffic_requests_total` | `nexus_pay_errors_total` (boundary `api`) | — |
| `database` (service → PostgreSQL) | `nexus_pay_latency_database_duration_ms` | — | `nexus_pay_errors_total` (categories `database_failure`, `database_timeout`) | pool acquisition latency, pool saturation |
| `raftline` (service → Raftline) | `nexus_pay_latency_raftline_duration_ms` | — | `nexus_pay_errors_total` (category `raftline_failure`), `nexus_pay_errors_circuit_breaker_open_total` | circuit breaker state |
| `external` (service → provider) | `nexus_pay_latency_external_duration_ms` | — | `nexus_pay_errors_total` (category `external_provider_error`), retry exhaustion, circuit breaker | retry / breaker metrics |
| `ai` (service → AI/model) | `nexus_pay_latency_ai_duration_ms` | — | `nexus_pay_errors_total` (category AI failure kept isolated) | — |
| `queue` (jobs/scheduler) | `nexus_pay_latency_queue_duration_ms` | `nexus_pay_traffic_jobs_created_total` | `nexus_pay_errors_total` (category `job_failure`) | `nexus_pay_saturation_queue_depth_gauge`, oldest job age |
| `webhook` (webhook receiver / delivery) | `nexus_pay_latency_webhook_duration_ms` | `nexus_pay_traffic_webhook_arrivals_total` | `nexus_pay_errors_total` (category `webhook_signature_failure`), delivery failures | — |

Error categories distinguish business rejections (for example insufficient
funds) from technical failures, so legitimate business outcomes are not
classified as infrastructure outages.

## Collection and export

- Logs: structured JSON lines written via the shared logger; no external log
  backend is required for the phase. The shared logger is the integration point
  for a future collector.
- Metrics: in-process counters/gauges/histograms exposed through
  `metricsSnapshot()` consumed by Nexus Control and health endpoints. No
  external scraper is introduced by this phase.
- Traces: process-local span store with bounded size (10,000 spans; oldest
  ended span evicted). Exposed through `getSpans()` / `getSpansForTrace()`.
- Audit: durable `adminAuditLog` writes via the append-only control audit
  service.

If an external collector is adopted later, the seams are the logging/metrics
registry and the tracing module — no business logic should change.

## Retention, sampling, sensitive data

- Spans: bounded store (10,000 entries) with oldest-ended-span eviction.
- Metrics: process-local, reset on restart; operational telemetry, not audit.
- Audit: retained indefinitely by default; explicit operator-only purge via
  `purgeAuditBefore`.
- Sampling: no head-based sampling yet; spans are capped by the store bound and
  the store is the retention control. External sampling can be layered onto the
  span store later.
- Sensitive data: `redact` in the shared logger redacts keys matching
  password/token/secret/otp/recovery/card/cvv/pin/credential patterns;
  trace context carries pseudonymous identifiers only.

## Failure behaviour when observability infrastructure is unavailable

- Logging: best-effort structured emission through the shared logger.
- Metrics: in-process registry, fail-safe.
- Traces: in-process store, fail-safe.
- Audit: never silently drops; write failures are logged and the primary
  operation is not interrupted (see [AUDITABILITY.md](./AUDITABILITY.md)).

## Non-goals

- No external log/metrics/trace backend is introduced in this phase.
- No customer-facing dashboard or product feature is added.
- No change to authoritative ledger or financial state transitions.
