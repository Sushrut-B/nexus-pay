# Observability, alerting & auditability

This directory documents the observability engineering-hardening phase for Nexus Pay. It complements the reliability-hardening phase (`docs/reliability/`) and the data-integrity phase (`docs/data-integrity/`).

## Scope

This phase focuses exclusively on:

- Structured JSON logging with correlation and trace IDs
- Distributed tracing across synchronous and asynchronous boundaries
- Four Golden Signals (latency, traffic, errors, saturation)
- Service-level indicators (SLIs) and objectives (SLOs)
- Actionable alerting with severity, runbooks, and escalation
- Durable, append-only audit events
- Nexus Control observability dashboard

It does **not** add product features or change the UI.

## Navigation

| Document | Contents |
| --- | --- |
| [HLD.md](./HLD.md) | Observability architecture and instrumentation boundaries |
| [LLD.md](./LLD.md) | Logging, metrics, tracing, and propagation implementation |
| [GOLDEN-SIGNALS.md](./GOLDEN-SIGNALS.md) | Latency, traffic, errors, and saturation |
| [SLO-SLI.md](./SLO-SLI.md) | Service indicators, objectives, and error budgets |
| [ALERTING.md](./ALERTING.md) | Alert conditions, severity, ownership, and escalation |
| [AUDITABILITY.md](./AUDITABILITY.md) | Audit-event architecture, integrity, and retention |
| [RUNBOOKS.md](./RUNBOOKS.md) | Investigation and recovery procedures |
| [TEST-STRATEGY.md](./TEST-STRATEGY.md) | Observability and auditability test coverage |
| [DECISIONS.md](./DECISIONS.md) | Architecture decisions and technology choices |

## Where the controls live

- `apps/web/lib/observability/tracing.ts` — Trace context, span creation, context propagation via AsyncLocalStorage, header injection/extraction
- `apps/web/lib/observability/golden-signals.ts` — Four Golden Signals instrumentation (latency, traffic, errors, saturation)
- `apps/web/lib/observability/slo.ts` — SLI definitions, SLO targets, error budget computation
- `apps/web/lib/observability/alerting.ts` — Actionable alert rules, durable alert recording and resolution
- `apps/web/lib/observability/audit.ts` — Durable audit events for payment lifecycle, refunds, merchant/provider changes, consent, admin actions
- `apps/web/app/control/observability/route.ts` — Nexus Control observability dashboard endpoint
- `apps/web/lib/resilience/logger.ts` — Structured JSON logging with redaction (existing, from reliability phase)
- `apps/web/lib/resilience/metrics.ts` — In-process counters, gauges, histograms (existing, from reliability phase)
- `tests/unit/observability/` — Tracing, golden signals, SLO, alerting, and audit tests

## Core rules

1. Observability must not become a failure domain. Telemetry export is bounded, nonblocking, and degrades gracefully when collectors are unavailable.
2. Business operations continue even if logging, metrics, or tracing backends are down.
3. Sensitive data (passwords, tokens, OTPs, card data) is redacted from logs, traces, and metrics.
4. Metric labels never contain raw user IDs, payment IDs, phone numbers, or other high-cardinality personal identifiers.
5. Audit records are append-only and never silently deleted or edited.
6. Trace context contains only pseudonymous identifiers — never customer data or credentials.

## Related documentation

- [Reliability engineering](../reliability/README.md) — Timeouts, idempotency, backpressure, retries, failure recovery
- [Data integrity](../data-integrity/README.md) — Schema contracts, safe migrations, transactional correctness
