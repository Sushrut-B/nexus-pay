# Failure scenarios and recovery matrix

This matrix lists failure scenarios, the expected behaviour, and the recovery
action. The automated test matrix in `tests/unit/resilience/` and the
integration suites cover the scenarios marked **[tested]**. Scenarios marked
**[operational]** are verified through runbook drills rather than automated
tests (they require live infrastructure: PostgreSQL + the five-node Raftline
cluster).

Each scenario references the control that mitigates it (see HLD.md and LLD.md
for configuration locations and default values).

## Payments and settlements

| Scenario | Expected behaviour | Recovery | Control |
| --- | --- | --- | --- |
| Database unavailable | Requests fail within the DB acquisition/query deadline; no unbounded connection waiting (pool ceiling 12, wait queue 20, 5s acquisition) | Operator restores PostgreSQL; pending intents stay durable | DB safeguards |
| Database query slow | Query deadline (5s read / 8s write) applies; statement is bounded; caller released | Kill long-running query; review slow query log | DB safeguards |
| Raftline does not respond | Payment intent moves to `UNKNOWN`; no second settlement; client shown "outcome unknown, check again" | Reconcile against the original idempotency key once Raftline is reachable | Ambiguous outcome handling; overall deadline 35s |
| Raftline leader changes mid-payment | Client re-resolves leadership via `/v1/cluster/status`, follows `leaderId` hints, preserves the original idempotency key | Payment continues under the same intent; no new key | LeaderLocator (5s cache TTL, 3 attempts) |
| Raftline 5xx on settlement | Treated as ambiguous → `UNKNOWN`, not retried blindly | Reconcile; never create a new settlement | `transformPaymentError` AMBIGUOUS |
| Client retries after gateway timeout | Original intent returned via `clientRequestId`; no second debit | None needed | Unique `userId_clientRequestId`; `Idempotency-Key` header |
| Same idempotency key, different payload | 409 `IDEMPOTENCY_KEY_PAYLOAD_CONFLICT` | Client corrects the payload or uses a new key | Fingerprint check |
| Two identical requests simultaneously | Exactly one business operation (unique constraint atomic reserve) | None | `withIdempotency` + unique constraint |
| Raftline commits but API response lost | Intent stays `PROCESSING`/`UNKNOWN`; retry or page reload reconciles via the original idempotency key; receipt replay returns `isIdempotentReplay` | Operator or customer re-opens the payment; reconciliation confirms settlement | Receipt verification + idempotent replay |
| Worker crashes after submitting settlement | Durable intent retains `UNKNOWN`; another claim or customer reload reconciles; no second debit because the idempotency key is unchanged | Reconciliation job re-reads the key | Durable operation record |
| Worker crashes before execution | Execution row stays `PENDING`/`RETRY_PENDING`; lease expires (5m); another worker reclaims | Next scheduler run claims it | Atomic claiming + lease |
| Queue full when scheduled payment due | Scheduler run capped at 25 executions; over-capacity runs rejected 503; due executions remain `PENDING` with visible age | Operator adds capacity or drains the queue; alert at 15m oldest age | Queue caps + overlap guard |
| Notification provider fails after settlement | Transaction remains `SETTLED`; notification queued in the outbox and retried; never reverses payment | Webhook worker retries with backoff; dead letter after 5 attempts | Outbox decoupled from settlement |

## Integration with dependencies

| Scenario | Expected behaviour | Recovery | Control |
| --- | --- | --- | --- |
| External provider returns 429 | Retry respects `Retry-After`; bounded retries do not amplify traffic | Wait for provider; circuit breaker opens if persistent | Retry policy + circuit breaker per provider |
| External provider returns 500 | Bounded retry (3 attempts, 20s overall) only where outcome ambiguous | Mark `UNKNOWN`; reconcile via original provider reference | External provider timeouts |
| External provider hangs | Explicit 8s read / 20s overall deadline; worker released; no indefinite occupation | Mark payment/bill `UNKNOWN`; reconciliation case | `withDeadline` on adapter calls |
| AI/model endpoint unavailable | Core wallet and payment functions continue; risk gate falls back to `ALLOW_WITH_MONITORING` | None for core paths | AI fallback policy; read-only gateway |
| One merchant floods the system | Per-merchant rate buckets and per-endpoint webhook outbox prevent global exhaustion | Rate limit that merchant; other merchants unaffected | Per-user/merchant rate limits |
| Database pool exhausted | Bounded wait; controlled 503 after acquisition timeout | Scale pool or kill long queries | Pool ceiling 12 + wait queue |

## Webhooks and background jobs

| Scenario | Expected behaviour | Recovery | Control |
| --- | --- | --- | --- |
| Duplicate webhook arrives | Business effect occurs once (provider + event ID dedup; state-machine validation) | None | `billProviderWebhook` unique constraint |
| Out-of-order webhook arrives | State machine rejects invalid regression; event recorded `OUT_OF_ORDER`; payment left for reconciliation | Operator reconciliation | `BILL_PAYMENT_TRANSITIONS` guard |
| Invalid webhook signature | Event rejected, status `FAILED`, audited | Provider fixes signing config | HMAC verification before persist |
| Webhook receiver crash | Delivery rows durable; worker reclaims on next run (lease 5m) | Next worker run | At-least-once outbox |
| Worker crash holding a job lease | Lease expires; job reclaimable; financial effect protected by idempotency key | Next run claims the job | Lease + idempotency |

## Circuit breakers

| Scenario | Expected behaviour | Recovery | Control |
| --- | --- | --- | --- |
| Circuit breaker opens | Calls to that dependency fail fast immediately; unrelated dependencies unaffected | Recovery window (30s) then one half-open probe | Per-dependency breaker |
| Circuit breaker recovers | Limited probe (1 request) verifies recovery; success closes the breaker | Automatic | Half-open probe |
| Circuit breaker vs reconciliation | Reconciliation reads are not blocked by an open payments breaker | N/A | Separate breaker instance for reconciliation |

## Observed weaknesses found during inspection (baseline findings)

| ID | Component | Scenario | Severity | Fix applied |
| --- | --- | --- | --- | --- |
| R-01 | `apps/web/lib/payments/ledger-lock.ts` | DB transaction held open (70s) during Raftline settlement call; connection pool exhaustion under slow ledger | Critical | Locks acquired in a short local transaction; ledger call runs outside any transaction |
| R-02 | Whole platform | No circuit breakers on Raftline or external providers; cascading failure risk | High | Per-dependency circuit breakers |
| R-03 | `packages/api-client` | Leader retries happen in a tight loop with no backoff; no overall deadline across attempts | High | Backoff 150ms→1s; `overallDeadlineMs` 35s |
| R-04 | `packages/database/src/index.ts` | No explicit pool limits, query/statement timeouts, or idle-transaction guards | High | `withFinancialTransaction`; documented pool/timeouts via connection string |
| R-05 | `apps/web/lib/api/client.ts` (frontend) | No timeout on browser fetch; client can wait indefinitely | Medium | Documented; route maxDuration bounds server; client deadline work tracked as follow-up |
| R-06 | `apps/web/lib/billing/payment-service.ts` | Provider `initiatePayment`/`getPaymentStatus` calls unbounded; errors swallowed | High | Deadline (20s overall) on both adapter calls; timeout → `UNKNOWN` |
| R-07 | `apps/web/lib/billing/billing-webhook-service.ts` | Provider webhook transitions bypass `BILL_PAYMENT_TRANSITIONS`; out-of-order events could regress state | High | Transition validation; `OUT_OF_ORDER` recording |
| R-08 | Worker-run routes | Manual scheduler/webhook runs could overlap interval-triggered runs | Medium | 503 overlap guard on both run routes |
| R-09 | `apps/web/lib/resilience` (new) | No centralized resilience configuration; timeouts scattered | High | Single config module with documented defaults |
| R-10 | Webhook/worker layer | No durable metrics or circuit-breaker visibility for operators | Medium | Metrics registry + `/control/reliability` view |

## How to read severity

- **Critical**: can duplicate a financial operation, corrupt wallet state, or exhaust a shared resource platform-wide.
- **High**: can cause prolonged outages or ambiguous financial outcomes requiring manual reconciliation.
- **Medium**: degrades observability or isolation; exploitable under load.
- **Low**: localised, self-healing, or sandbox-only.
