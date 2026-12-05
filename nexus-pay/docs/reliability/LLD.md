# Low-level design — timeout enforcement, idempotency, retries and safeguards

This document describes the actual implementation of resilience controls in
Nexus Pay. Everything here is implemented in source; nothing is described as
implemented that is only proposed.

## Centralized configuration

`apps/web/lib/resilience/config.ts` is the single source of truth. Every
timeout, retry, backoff, circuit-breaker threshold and concurrency limit is
defined there with documented defaults, overridable through environment
variables (`NEXUS_*` prefixes). Values are frozen at load time so no module can
mutate the operational baseline.

Key defaults:

| Control | Default | Env override |
| --- | --- | --- |
| DB connection acquisition | 5s | `NEXUS_DB_CONNECTION_ACQUISITION_TIMEOUT_MS` |
| DB connection establishment | 5s | `NEXUS_DB_CONNECTION_ESTABLISHMENT_TIMEOUT_MS` |
| DB query (read) | 5s | `NEXUS_DB_QUERY_TIMEOUT_MS` |
| DB query (write) | 8s | `NEXUS_DB_WRITE_QUERY_TIMEOUT_MS` |
| DB transaction | 10s | `NEXUS_DB_TRANSACTION_TIMEOUT_MS` |
| DB idle transaction | 60s | `NEXUS_DB_IDLE_TRANSACTION_TIMEOUT_MS` |
| DB lock wait | 2s | `NEXUS_DB_LOCK_TIMEOUT_MS` |
| DB pool max | 12 | `NEXUS_DB_POOL_MAX_CONNECTIONS` |
| Raftline read | 5s | `NEXUS_RAFTLINE_READ_TIMEOUT_MS` |
| Raftline settlement/fund | 25s | `NEXUS_RAFTLINE_SETTLEMENT_TIMEOUT_MS` |
| Raftline overall deadline | 35s | `NEXUS_RAFTLINE_OVERALL_DEADLINE_MS` |
| Raftline leader cache TTL | 5s | `NEXUS_RAFTLINE_LEADER_CACHE_TTL_MS` |
| Raftline cluster status (per node) | 3s | `NEXUS_RAFTLINE_CLUSTER_STATUS_TIMEOUT_MS` |
| Raftline leader attempts | 3 | `NEXUS_RAFTLINE_MAX_LEADER_ATTEMPTS` |
| Raftline leader backoff base/max | 150ms / 1s | `NEXUS_RAFTLINE_LEADER_RETRY_BASE_MS` / `_MAX_MS` |
| External provider connect | 3s | `NEXUS_EXTERNAL_PROVIDER_CONNECTION_TIMEOUT_MS` |
| External provider read | 8s | `NEXUS_EXTERNAL_PROVIDER_READ_TIMEOUT_MS` |
| External provider overall | 20s | `NEXUS_EXTERNAL_PROVIDER_OVERALL_DEADLINE_MS` |
| External provider attempts | 3 | `NEXUS_EXTERNAL_PROVIDER_MAX_ATTEMPTS` |
| External provider backoff | 500ms base, 8s max, jitter 0.5 | `NEXUS_EXTERNAL_PROVIDER_BASE_BACKOFF_MS` / `_MAX_MS` |
| AI model connect/read | 2s / 5s | ... |
| AI model overall | 10s, 1 attempt | ... |
| Outbound webhook connect/read | 2s / 8s | ... |
| Outbound webhook overall | 10s, max 5 attempts | ... |
| Circuit breaker threshold | 5 failures / 60s, recover 30s, 1 half-open probe | `NEXUS_CIRCUIT_BREAKER_*` |
| Global in-flight requests | 200 | `NEXUS_API_MAX_IN_FLIGHT_REQUESTS` |

## HTTP and SDK calls

`apps/web/lib/resilience/http-client.ts` (`ResilientHttp`):

- Explicit connect and read deadlines per call via `AbortSignal` (`deadlineSignal`).
- One overall deadline per operation is applied by the caller
  (`apps/web/lib/resilience/retry.ts`, `withDeadline` in `time.ts`).
- Aborted requests are cancelled through the fetch signal; callers are released
  when the deadline expires (`DeadlineExceededError`).
- Errors are classified: `DNS`, `TLS`, `CONNECT_ERROR`, `CONNECT_TIMEOUT`,
  `READ_TIMEOUT`, `HTTP_ERROR`, `ABORTED`, `UNKNOWN`.
- HTTP 4xx are definitive rejections; 5xx and 429 leave the outcome ambiguous.
- **A timeout is never treated as proof the remote operation failed.**
- Circuit breaker is per dependency (`createResilientHttp(dependency)`), so one
  unhealthy dependency never trips another's breaker.

The Raftline SDK (`packages/api-client`):

- `timeoutMs` for reads, `settlementTimeoutMs` for settlement/funding writes
  (SDK-level, not library defaults).
- `leaderRequest` enforces an `overallDeadlineMs` across leader discovery and
  all attempts; backoff (150ms → 1s) between leader attempts.
- Leadership is resolved dynamically from `/v1/cluster/status` across all
  configured nodes, following `leaderId` hints; no node is assumed permanent.
- `NOT_LEADER` responses invalidate the cached leader and retry within the
  overall deadline.
- Timeout/5xx on a settlement or funding write returns `AMBIGUOUS` with
  `ambiguous: true`; callers mark the operation `UNKNOWN` and reconcile — they
  never create a new financial operation.

## Database

`packages/database/src/index.ts`:

- Single PrismaClient per process; query logging disabled (avoids leaking
  password/session hashes).
- Pool sizing and timeouts are set through the DATABASE_URL connection string
  (`connect_timeout`, `statement_timeout`, `idle_in_transaction_session_timeout`,
  `lock_timeout`, `connection_limit`); documented defaults target pool max 12,
  acquisition 5s, statement 5–8s, transaction 10s, idle transaction 60s, lock 2s.
- `withFinancialTransaction(fn, { maxWaitMs, timeoutMs })` wraps financial
  mutations with explicit bounds (default 5s wait, 10s timeout).
- Transactions hold only local work; Raftline/external calls happen outside the
  transaction (`apps/web/lib/payments/ledger-lock.ts`).
- Advisory ledger locks (`pg_advisory_xact_lock`) are acquired in sorted order
  inside a short transaction and released before the ledger call.

## Idempotency

`apps/web/lib/resilience/idempotency.ts` + `packages/database/prisma/schema.prisma`
(`idempotency_keys` table, migration `20261121070000_idempotency_keys`).

Contract per operation:

1. Stable operation identity at the boundary (`clientRequestId` for
   payments/funding; `Idempotency-Key` header where accepted).
2. Scoped to the authenticated user (`scopeType: "USER"`, `scope: userId`);
   merchant and tenant scopes supported.
3. Key persisted with operation type and ownership before the business effect.
4. Canonical request fingerprint (SHA-256 of sorted JSON payload).
5. Reuse of the same key with a different fingerprint → 409
   `IDEMPOTENCY_KEY_PAYLOAD_CONFLICT`.
6. Valid duplicate → the original result is replayed; no business effect
   repeats.
7. Concurrent same-key requests: PostgreSQL unique constraint on
   `(scopeType, scope, operationType, key)` makes the reserve atomic — exactly
   one caller executes.
8. Result persisted durably (`COMPLETED` with `resultJson`) before returning.
9. Retention: 30 days default TTL per key (`expiresAt`).
10. Expired keys are deleted on reserve, so genuine retries can re-reserve.

Coverage:

| Operation | Idempotency boundary | Enforcement |
| --- | --- | --- |
| P2P payment send | `clientRequestId` (body), optional `Idempotency-Key` header | Unique `userId_clientRequestId` + `withIdempotency` on the send route |
| Simulated funding | `clientRequestId` | Unique `userId_clientRequestId` |
| Wallet provisioning | generated account id | Raftline idempotency key + UNKNOWN provisioning state |
| Bill payment | `idempotencyKey` | Unique `idempotencyKey` on `billPaymentIntent`; state-machine validated transitions |
| Merchant payment / checkout | payment intent idempotency key | Reuses verified payment service; no direct balance mutation |
| Refund request | `merchantRefundRequest` (create per payment + amount check) | Request + review only; no money moved (Raftline has no reversal) |
| Scheduled payment | `executionKey = scheduleId:scheduledFor` reused as clientRequestId | Atomic execution claiming; max 3 attempts |
| Subscription billing | durable subscription occurrences | Same schedule engine; one occurrence executes at most once |
| Webhook delivery | `merchantWebhookDelivery` per endpoint + event | Outbox with at-least-once delivery, dead letter after 5 attempts |
| Incoming provider webhook | provider + event ID | Deduplication before processing; signature verification first |
| Notification dispatch | outbox row | Durable, retried independently of settlement |
| Admin / security actions | audit log | Append-only audit; mutations guarded by role and idempotency keys where accepted |

Critical financial rule: an uncertain outcome retains the original operation ID
and idempotency key, is marked `UNKNOWN`/`RECONCILIATION_REQUIRED`, is
reconciled against Raftline using the original idempotency key, and is never
blindly replayed with a new key.

## Retry policy

`apps/web/lib/resilience/retry.ts` (`retryWithPolicy`):

- Retry only retryable operations (caller-supplied `isRetryable`;
  `defaultIsRetryable` retries `UNAVAILABLE`/`TIMEOUT`/`RATE_LIMITED`/`NOT_LEADER`
  Raftline errors and never `CONFLICT`/`NOT_FOUND`/`REQUEST_REJECTED`/
  `UNAUTHORIZED`).
- Exponential backoff with randomized jitter; max attempt count; overall
  deadline across all attempts.
- No nested retry loops across layers; no retry amplification between clients,
  gateway, workers and SDKs.
- Financial operations with uncertain outcomes are never automatically retried.

## Circuit breakers

`apps/web/lib/resilience/circuit-breaker.ts`:

- Closed → Open → Half-open states; configurable failure threshold (5), window
  (60s), recovery window (30s), max half-open probes (1).
- Per-dependency registry (`getCircuitBreaker(name)`); one breaker per
  dependency — no global breaker.
- Open breaker fails fast (`CircuitBreakerError`) instead of contacting an
  unhealthy dependency.
- State transitions and counts exposed as metrics (`listCircuitBreakers`).
- Reconciliation of already-submitted transactions uses its own breaker
  instance so an open breaker never blocks reconciliation.

## Queues and workers

- Scheduled-payment runner: 25 executions per run, sequential, atomic claiming,
  max 3 attempts with 60s×attempt backoff, overlap guard rejects concurrent
  runs with 503.
- Webhook outbox worker: 20 deliveries per run, fan-out into durable delivery
  rows, exponential backoff (60s base, max 5min), max 5 attempts, dead letter;
  overlap guard rejects concurrent manual runs with 503.
- Bill sync worker: 25 jobs per run, 5-minute lease, max 3 attempts.
- Every worker has an in-process running guard so interval-triggered and
  manually triggered runs never overlap.
- No unbounded in-memory buffering; all queues are PostgreSQL-backed rows.
- Accepted financial work is never silently dropped: if a job cannot be
  admitted it is rejected before acceptance or persisted durably with a pending
  state.

## Webhooks

Outbound (Nexus Pay → merchants): HMAC-SHA256 signatures, durable outbox,
atomic claiming, backoff retries, dead letter, delivery status and error
history. Incoming (providers → Nexus Pay): signature verification before
processing, provider + event ID deduplication, state-machine-validated
transitions (out-of-order events never regress state), invalid signatures
rejected and audited.

## Graceful shutdown

`apps/web/lib/resilience/shutdown.ts`: registered hooks run with a bounded
deadline (15s default), then the Prisma pool disconnects. Signal handlers
(SIGTERM/SIGINT) are installed from `apps/web/instrumentation.ts` at server
startup.

## Observability

`apps/web/lib/resilience/metrics.ts` (in-memory counters, gauges,
histograms) and `apps/web/lib/resilience/logger.ts` (structured JSON logs with
redaction of sensitive fields, correlation via `requestId`/`jobId`).

Nexus Control exposes `/control/reliability` (GET, authenticated admin,
audited): circuit-breaker status, idempotency replays/conflicts, queue depth
and age, uncertain payment and funding counts, oldest unresolved payment age,
and recent reliability metric samples. Source is labelled `NEXUS_OBSERVED`;
when a signal is unavailable it is reported as absent rather than fabricated.
