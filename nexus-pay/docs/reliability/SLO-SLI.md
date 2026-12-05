# Service-level indicators and objectives

This document proposes service-level indicators (SLIs) and objectives (SLOs)
for the reliability controls implemented in this phase. It distinguishes
**targets** (objectives) from **measured performance** (what the platform
currently exposes). No measurements are fabricated: where telemetry is not yet
instrumented, the SLI is listed as "not yet measured".

## Measurement source

Live, process-local metrics come from `apps/web/lib/resilience/metrics.ts`
(counters, gauges, histograms) and durable state from PostgreSQL
(`paymentIntent`, `fundingOperation`, `merchantWebhookDelivery`,
`scheduledPaymentExecution`, `idempotency_keys`). Nexus Control exposes them at
`/control/reliability` (labelled `NEXUS_OBSERVED`). Metrics reset on process
restart; they are operational telemetry, not durable audit records.

## API SLIs

| SLI | Target (SLO) | Measured | Notes |
| --- | --- | --- | --- |
| Successful payment requests | ≥ 99.9% | Not yet measured | Defined as a final verified outcome (settled/rejected) within the overall deadline |
| Payment requests completing within deadline | ≥ 99% within 35s | Not yet measured | Raftline overall deadline |
| 429 responses under load | Rate-limited clients served 429, not 500 | Not yet measured | Per-user buckets |
| 503 responses (overload) | < 0.1% of requests outside planned maintenance | Not yet measured | Overlap guards + pool ceiling |
| Idempotency replays served without re-execution | 100% of valid duplicate keys | Not yet measured | `withIdempotency` replays |

## Database SLIs

| SLI | Target | Measured | Notes |
| --- | --- | --- | --- |
| Connection acquisition within deadline | 100% within 5s | Not yet measured | Pool ceiling rejects after wait queue |
| Queries exceeding statement timeout | 0% | Not yet measured | `statement_timeout` via connection string |
| Idle-in-transaction violations | 0 | Not yet measured | 60s guard |
| Transactions held open during external calls | 0 | Not yet measured | `ledger-lock.ts` restructure; code review |

## Raftline SLIs

| SLI | Target | Measured | Notes |
| --- | --- | --- | --- |
| Read calls within deadline | ≥ 99% within 5s | Not yet measured | `timeoutMs` |
| Settlement calls within overall deadline | ≥ 99% within 35s | Not yet measured | Includes leader retries |
| Payments left `UNKNOWN` > 1 hour | 0 (all reconciled or resolved) | Durable: countable | Queryable in PostgreSQL |
| Duplicate settlements from timeout replay | 0 | Durable: countable | Idempotency key never rotated |

## Queue and worker SLIs

| SLI | Target | Measured | Notes |
| --- | --- | --- | --- |
| Queue depth (non-financial) | Alert above 100 pending | Not yet measured | Queue depth observable |
| Oldest job age | Alert above 15m | Durable: countable | `nextAttemptAt` age |
| Dead-lettered webhook deliveries | Alert on any increase | Durable: countable | `merchantWebhookDelivery` status DEAD_LETTER |
| Worker overlap rejections | Alert on any 503 from overlap guard | Not yet measured | Route responses |

## External dependency SLIs

| SLI | Target | Measured | Notes |
| --- | --- | --- | --- |
| Provider calls within deadline | ≥ 99% within 20s overall | Not yet measured | `EXTERNAL_PROVIDER` deadlines |
| Circuit breaker open time | Minimised; automatic recovery after 30s | Observable via `/control/reliability` | Per-dependency breakers |
| Ambiguous provider outcomes reconciled | 100% before any further action | Durable: countable | `UNKNOWN` states |

## Financial integrity SLIs (highest priority)

| SLI | Target | Measured | Notes |
| --- | --- | --- | --- |
| Duplicate financial operations from client retries | 0 | Durable: countable | Idempotency + unique constraints |
| Debits without verified receipt | 0 | Durable: countable | Receipt verification before `SETTLED` |
| Reconciliation backlog (UNCERTAIN > 24h) | 0 | Durable: countable | `UNKNOWN`/`RECONCILIATION_REQUIRED` aged |
| Idempotency key conflict events | Alert on any | Not yet measured | Counter `nexus_pay_idempotency_conflict_total` |

## Target vs measured — current status

All targets above are **proposed objectives**, not measured baselines. The
platform emits the counter/gauge/histogram samples listed in the "Measured"
column only where the code already increments them
(`nexus_pay_idempotency_replay_total`, `nexus_pay_webhook_out_of_order_total`,
`nexus_pay_provider_call_aborted_total`, `nexus_pay_shutdown_*`,
`nexus_pay_ledger_lock_error_total`). The rest require the durable PostgreSQL
queries shown, which can be run against a live instance.
