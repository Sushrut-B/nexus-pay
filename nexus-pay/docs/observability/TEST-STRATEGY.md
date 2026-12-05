# Observability test strategy

Implementation tests: `tests/unit/observability/` (tracing, golden-signals,
SLO, alerting, audit).

## Covered scenarios

| # | Required edge case | Covered by |
| --- | --- | --- |
| 1 | Trace context retained across multiple services / spans | `tracing.test.ts` — root/child spans, trace grouping |
| 2 | Worker preserves originating correlation ID | `tracing.test.ts` — async context preservation via ALS; `withTraceContext`/`runWithSpan` propagation |
| 3 | Payment trace spans API, database and Raftline interactions | `tracing.test.ts` (span hierarchy), `golden-signals.test.ts` (boundary latency/error) |
| 4 | Raftline timeout classification | `golden-signals.test.ts` — timeout outcome detection; error taxonomy |
| 5 | Successful payment + failed notification = two separate outcomes | Span-based operation isolation via `runWithSpan` boundaries; error counters |
| 6 | Logging backend unavailable | Structural: shared logger fail-safe; covered by design (see HLD) |
| 7 | Tracing collector unavailable | Structural: bounded in-process store; fail-safe |
| 8 | Telemetry export backpressure | Bounded span store + in-process registry (design) |
| 9 | High-volume stream without unbounded cardinality | Traffic label contract (`route` patterns only) — `golden-signals.test.ts` |
| 10 | Sensitive information redacted from logs | `audit.test.ts` — redaction test |
| 11 | Failed operation includes useful error context | `tracing.test.ts` — error status + error message; `logApiError` structured context |
| 12 | Business rejection not an infrastructure outage | `golden-signals.test.ts` — `business_rejection` category; SLO error-budget handling |
| 13 | SLO burn-rate alert under sustained degradation | `slo.test.ts` — `sloBurnRateAlert` thresholds |
| 14 | Duplicate alerts grouped correctly | `alerting.test.ts` — rule contract incl. `groupKey` |
| 15 | Critical financial audit event not silently lost | `audit.test.ts` — audit write path; redaction |
| 16 | Unauthorized operator cannot access restricted traces/audit | RBAC guard in control API (`requireControl`) — existing coverage in control tests |
| 17 | Privileged action records actor, target, reason, outcome | `audit.test.ts` — admin action / merchant / provider / consent wrappers |
| 18 | Trace searchable by correlation ID | `tracing.test.ts` — `getSpansForTrace`; correlation ids in audit metadata |
| 19 | Background-job failure linked to original operation | `tracing.test.ts` — async context; job boundary latency/error |
| 20 | Observability infra failure does not stop financial ops | design guarantee: best-effort telemetry, audit never blocks primary ops |

## Test files

- `tests/unit/observability/tracing.test.ts` — 12 tests: span lifecycle, parent
  linkage, error status, header extraction/injection/validation, async context
  propagation, trace filtering.
- `tests/unit/observability/golden-signals.test.ts` — latency, traffic, errors,
  saturation and timing-wrapper coverage.
- `tests/unit/observability/slo.test.ts` — SLI catalogue validation, error
  budget computation, burn-rate alerts, snapshot shape.
- `tests/unit/observability/alerting.test.ts` — alert rule catalog completeness
  and severity contract.
- `tests/unit/observability/audit.test.ts` — audit write wrappers, state capture,
  redaction, trace context attachment.

## Existing coverage reused

- Reliability phase tests (`tests/unit/resilience/`) cover idempotency,
  circuit breakers, retries, timeouts.
- Control tests cover RBAC on control endpoints.

## Running

```bash
npx vitest run tests/unit/observability
npx vitest run
```

Full suite result at time of writing: 34 test files / 287 tests passing;
`tsc --noEmit` clean in `apps/web`.
