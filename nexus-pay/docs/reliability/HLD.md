# High-level design — failure boundaries and resilience architecture

This document describes the failure-boundary architecture for Nexus Pay, the
timeouts and retry budgets applied at each boundary, and how failures are
isolated so one dependency cannot cascade into a platform-wide outage.

All values below are the **documented defaults** from
`apps/web/lib/resilience/config.ts`, the single source of truth for resilience
configuration. Timeouts are appropriate to the operation: a read-only dashboard
query does not share a deadline with a financial settlement.

## Failure domains

### 1. Customer frontend → API gateway

| Parameter | Value |
| --- | --- |
| Connection timeout | Browser/fetch default (no explicit client timeout; the gateway enforces deadlines) |
| Request timeout | Same as application boundary below |
| Overall operation deadline | Route `maxDuration` — 40s for payments/funding, 60s for webhook runs, 120s for scheduler runs |
| Retry eligibility | Client retries are idempotency-keyed; a client retry reuses the same `clientRequestId` / `Idempotency-Key` |
| Max attempts | Client-driven; bounded by server idempotency records |
| Backoff | Exponential backoff with jitter recommended client-side; server returns `Retry-After` on 429 |
| Circuit breaker | None at this boundary (client side) |
| Concurrency limits | Per-user rate limits (payment: 8/min, funding: 8/min, read: 60/min, worker run: 5/min) |
| Failure response | 429 with `Retry-After` when rate limited; 413 for oversized bodies (>64KB) |
| Recovery | Client retries after `Retry-After` window |
| Observability | `X-Request-Id` correlation header on every response; structured error logs |

### 2. API gateway → application services

Same-process (Next.js route handlers call in-process services). No network
calls; enforced via request body limits, rate limiting and in-flight request
ceiling (200 global in-flight requests; 503 when a worker run is already in
progress).

### 3. Application services → PostgreSQL

| Parameter | Value |
| --- | --- |
| Connection acquisition timeout | 5s |
| Connection establishment timeout | 5s (via `connect_timeout` in DATABASE_URL) |
| Query execution timeout (read) | 5s (`statement_timeout`) |
| Query execution timeout (write) | 8s |
| Transaction timeout | 10s (local work only) |
| Idle transaction timeout | 60s (`idle_in_transaction_session_timeout`) |
| Lock timeout | 2s (`lock_timeout`) |
| Pool max connections | 12 |
| Pool wait queue | 20 |
| Retry eligibility | No retries on timeout; fail fast |
| Circuit breaker | None (local resource; backpressure via pool ceiling) |
| Concurrency limits | Pool ceiling + wait queue; acquisitions beyond wait queue fail fast |
| Failure response | 503 `DATABASE_ERROR` within deadlines; no unbounded connection waiting |
| Recovery | Connection pool recovers automatically; operators scale pool or kill long queries |
| Observability | Pool utilization, acquisition latency, query latency, lock waits |

**Rule:** database transactions are never held open while waiting for Raftline or
external HTTP calls (`apps/web/lib/payments/ledger-lock.ts` acquires advisory
locks in a short local transaction and runs the ledger call outside any
transaction).

### 4. Application services → Raftline (authoritative ledger)

| Parameter | Value |
| --- | --- |
| Connection timeout | 1s |
| Read timeout | 5s (account lookup, transaction read) |
| Write/settlement timeout | 25s (settle, fund, account create) |
| Overall operation deadline | 35s across leader discovery and all retries |
| Cluster-status discovery timeout | 3s per node |
| Leader cache TTL | 5s (leadership resolved dynamically; no node is assumed permanent leader) |
| Max leader attempts | 3 |
| Retry eligibility | Only connection failures on idempotent reads (GET); never on settlement/funding writes after they may have reached the ledger |
| Max attempts | 3 leader-resolution attempts |
| Backoff | 150ms base, exponential, max 1s, no jitter on leader retries (small attempt count) |
| Circuit breaker | Per-node/per-dependency; open = fail fast; reconciliation reads use their own breaker instance so an open breaker never blocks reconciliation of submitted transactions |
| Concurrency limits | Ledger advisory locks serialize same-account writes; per-wallet row lock serializes creation |
| Failure response | Timeout → `UNKNOWN` / `RECONCILIATION_REQUIRED`, never retried blindly |
| Recovery | Reconciliation job re-reads the original idempotency key; operator-driven reconciliation in Nexus Control |
| Observability | Raftline latency, timeout rate, ambiguous outcomes, circuit-breaker state |

### 5. Raftline → cluster nodes

Handled inside the Raftline cluster (Java, separate repository). Nexus Pay
observes via `/v1/cluster/status` on each node; dynamic leader resolution
(`LeaderLocator`) probes all nodes and follows `leaderId` hints when no node
reports `LEADER`.

### 6. Application services → external providers (biller, FX, travel, insurance, credit)

| Parameter | Value |
| --- | --- |
| Connection timeout | 3s |
| Read timeout | 8s |
| Overall deadline | 20s across retries |
| Max attempts | 3 |
| Backoff | 500ms base, exponential, max 8s, jitter 0.5 |
| Retry eligibility | Timeouts, connection errors, 5xx, 429 only; never 4xx business errors |
| Circuit breaker | One per provider dependency (isolated) |
| Concurrency limits | Per-call deadline bounds worker occupation |
| Failure response | Fail fast within deadline; provider uncertainty → `UNKNOWN`/`RECONCILIATION_REQUIRED`, reconciliation case opened |
| Recovery | Circuit half-open probes; manual reconciliation via original provider reference |
| Observability | Per-provider latency, timeout rate, error rate, breaker state, 429 responses |

### 7. Application services → AI/model endpoints

AI is noncritical and must never block wallet or payment functions.

| Parameter | Value |
| --- | --- |
| Connection timeout | 2s |
| Read timeout | 5s |
| Overall deadline | 10s |
| Max attempts | 1 (best-effort, no blind retry) |
| Circuit breaker | Per-endpoint |
| Failure response | Fallback action (read-only gate never blocks payments); fallback is `ALLOW_WITH_MONITORING` by default |
| Isolation | Finance Assistant risk gateway is read-only: it never mutates wallets, intents or Raftline |

### 8. API services → background queues

| Parameter | Value |
| --- | --- |
| Webhook concurrency per run | 20 deliveries |
| Scheduler concurrency per run | 25 executions |
| Bill-sync concurrency per run | 25 jobs |
| Job lease | 5 minutes |
| Oldest-job alert threshold | 15 minutes |
| Retry eligibility | Yes, bounded (max 5 webhook attempts, max 3 schedule attempts, max 3 bill-sync attempts) |
| Backoff | Webhook: 60s base exponential, max 5min; schedule: 60s × attempt |
| Overload behaviour | Concurrent run requests rejected with 503; accepted financial jobs are durable and visible as pending |
| Observability | Queue depth, oldest job age, throughput, retry count, dead-letter count |

### 9. Background workers → external services

Same as boundary 6, per provider, with deadlines so a slow provider never
occupies a worker indefinitely.

### 10. Webhook receivers → internal processing

Incoming provider webhooks: HMAC signature verification, provider + event ID
deduplication (`billProviderWebhook`, `internationalPaymentWebhook`,
`insuranceProviderWebhook`, `creditProviderWebhook`, `travelWebhook` state),
state-machine-validated transitions, no out-of-order regression.

### 11. Scheduled jobs → payment execution

Stable execution key (`scheduleId:scheduledFor`) reused as the payment
idempotency key; atomic claiming (`PENDING/RETRY_PENDING → PROCESSING`);
max 3 attempts; definitive rejections (insufficient funds, closed accounts) are
not retried; ambiguous outcomes retry with backoff.

### 12. Notification delivery → other business operations

Outbox pattern (`merchantWebhookEvent` → `merchantWebhookDelivery`);
delivery never runs inside settlement transactions; notification failure never
rolls back a successful payment.

## Failure isolation rules

- AI/model endpoint failure → wallet balance retrieval still works (balance
  source marked `RAFTLINE_TIMEOUT`/`RAFTLINE_UNAVAILABLE`, wallet remains
  usable).
- Notification provider failure → payment stays `SETTLED`; webhook queued for
  retry, never reversed.
- Analytics failure → payment settlement unaffected.
- Slow external biller → per-provider deadline (20s) frees the worker; payment
  marked `UNKNOWN` rather than hanging.
- One merchant's webhook backlog → per-merchant endpoints and outbox rows;
  backlog delays that merchant's deliveries, not others.
- Failed background export → login and payment paths never call export workers.

## Resource isolation

Critical (payment/settlement/wallet mutation), important (webhooks,
subscriptions, bill provider processing, refunds, cashback) and noncritical
(analytics, AI insights, reports, notifications, exports) workloads use
independent rate-limit buckets, queue concurrency caps and worker intervals so
noncritical load cannot starve critical financial work.
