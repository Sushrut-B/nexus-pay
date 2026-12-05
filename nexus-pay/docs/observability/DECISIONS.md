# Architecture decisions — observability

## Decision 1: Reuse the existing resilience logger and metrics registry

- **Context**: The project already had structured JSON logging
  (`apps/web/lib/resilience/logger.ts`) and an in-process metrics registry
  (`apps/web/lib/resilience/metrics.ts`) from the reliability phase.
- **Decision**: Reuse both rather than introducing a new logging/metrics backend
  or library.
- **Consequences**: No new infrastructure dependency; the phase adds no
  collector. Integration seams exist for future backends.

## Decision 2: Lightweight process-local tracing with AsyncLocalStorage

- **Context**: Distributed tracing was absent.
- **Decision**: Implement a process-local trace store using
  `node:async_hooks` `AsyncLocalStorage` with W3C-style headers
  (`x-trace-id`, `x-span-id`, `x-parent-span-id`) and hex-encoded IDs.
- **Consequences**: No external collector required; propagation works across
  async boundaries without threading context manually; a future OpenTelemetry
  exporter can be attached at the store boundary.

## Decision 3: In-process metrics registry, no external scraper

- **Context**: No metrics backend configured.
- **Decision**: Keep counters/gauges/histograms in-process and expose via
  `metricsSnapshot()` consumed by Nexus Control.
- **Consequences**: Metrics reset on process restart; operational only, not
  audit data; no cardinality explosion guard needed beyond low-cardinality
  labels.

## Decision 4: Audit through the existing append-only admin audit log

- **Context**: Security-relevant actions needed durable audit records.
- **Decision**: Extend the existing `adminAuditLog` (append-only, no update/delete
  API) via audit wrappers instead of creating a parallel audit table.
- **Consequences**: Single audit store; trace context and redaction integrated
  at the wrapper boundary.

## Decision 5: Error categories separate business rejections from technical failures

- **Context**: Infrastructure alerts must not fire for legitimate business
  outcomes (e.g. insufficient funds).
- **Decision**: Emit golden-signal errors with explicit categories
  (`business_rejection`, `database_failure`, etc.).

## Decision 6: SLO targets are proposed until measured

- **Context**: No sufficient telemetry history existed.
- **Decision**: Publish proposed targets (e.g. login 99.9%, payment initiation
  99.5%, payment confirmation p99 ≤ 5000 ms) with `targetType: "proposed"`;
  error budgets become measurable only when real SLI values exist.

## Decision 7: Alert deduplication via group key

- **Context**: Repeated notifications for the same incident are noisy.
- **Decision**: Key durable alerts by rule `groupKey` fingerprint with status
  lifecycle (`OPEN`, `ACKNOWLEDGED`, `RESOLVED`).

## Decision 8: Telemetry must not become a failure domain

- **Context**: Observability must not block financial operations.
- **Decision**: Best-effort telemetry paths, bounded buffers, audit write
  failures never interrupt primary operations.
