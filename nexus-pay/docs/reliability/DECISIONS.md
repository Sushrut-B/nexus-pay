# Architecture decisions — reliability hardening

## D-01: Centralized resilience configuration

**Decision:** One module (`apps/web/lib/resilience/config.ts`) holds every
timeout, retry, backoff, circuit-breaker threshold and concurrency limit, with
documented defaults and environment overrides.

**Rationale:** Timeouts were scattered (route `maxDuration`, SDK defaults, a
70s lock transaction, hardcoded 3s node probes). A read-only dashboard query
and a financial settlement must not share a deadline. Centralization makes the
budget reviewable and prevents accidental regression.

**Trade-off:** Configuration lives in the application package; deployment
overrides use environment variables (`NEXUS_*`).

## D-02: No database transaction during Raftline calls

**Decision:** `withLedgerAccountLocks` now acquires PostgreSQL advisory locks in
a short local transaction and runs the Raftline call outside any transaction.

**Rationale:** The previous 70s transaction wrapped a 25s settlement call: a
slow ledger held connections and exhausted the pool, cascading to unrelated
endpoints. Ledger mutual exclusion is already provided by Raftline's
consensus-log idempotency records and by the atomic status claim callers make.

**Trade-off:** Cross-account same-wallet serialization now relies on Raftline
plus the wallet row lock in `getOrCreatePaymentIntent`, not a long advisory
lock. Acceptable because Raftline applies each settled command serially under
its idempotency key.

## D-03: Timeout is not failure

**Decision:** Raftline/provider timeouts return `ambiguous: true`; the payment
intent is marked `UNKNOWN`/`RECONCILIATION_REQUIRED` and reconciled against
the original idempotency key. No new key, no replay.

**Rationale:** Raftline may have committed the settlement before the response
was lost. Blindly retrying with a new key risks a double debit. This follows
the existing core financial rule (README).

**Trade-off:** Customers see "outcome unknown" and must re-check; operators
need a reconciliation path (Nexus Control → Payments → Reconciliation).

## D-04: Per-dependency circuit breakers

**Decision:** One circuit breaker per dependency
(`getCircuitBreaker(name)` in `apps/web/lib/resilience/circuit-breaker.ts`);
no global breaker.

**Rationale:** An unhealthy Raftline node must not trip the breaker for an
external biller, and vice versa. Reconciliation reads use their own breaker
instance so an open breaker never blocks reconciliation of submitted
transactions.

**Trade-off:** Process-local breakers mean each node trips independently in a
multi-node deployment; that is intentional failure isolation.

## D-05: Idempotency key stored before the business effect

**Decision:** `withIdempotency` reserves a PostgreSQL row (`idempotency_keys`,
unique on `scopeType, scope, operationType, key`) with `PENDING` status before
executing; the result is written back (`COMPLETED`/`FAILED`) before returning.

**Rationale:** Unique constraint makes concurrent same-key requests atomic
across workers and nodes. Persisting before the effect means a crash never
leaves a key owned by a dead worker; the row outcome survives restart.

**Trade-off:** One extra write per mutation; acceptable for financial
operations. The `Idempotency-Key` header is enforced on the payment send route;
other mutations keep their existing boundary (`clientRequestId`,
`idempotencyKey` columns with unique constraints).

## D-06: No silent drops for financial work

**Decision:** Queues are PostgreSQL-backed (no unbounded in-memory buffering).
When capacity is exceeded, new noncritical work is rejected with 503; accepted
financial jobs remain `PENDING` with a visible age; overlap guards reject
concurrent worker runs.

**Rationale:** A slow biller or full queue must never silently lose a payment.
Operators see queue depth and oldest job age in `/control/reliability`.

## D-07: Observability without sensitive data

**Decision:** Structured JSON logs redact sensitive keys (password, token,
secret, OTP, card fields...); correlation uses `requestId`/`jobId`, never
customer data; metrics labels avoid personal identifiers.

**Rationale:** Logs go to console/standard collection; secrets must never be
persisted in log values.

## D-08: Nexus Control reliability view, read-only

**Decision:** `/control/reliability` (GET, authenticated, audited) exposes live
circuit-breaker state, idempotency replays/conflicts, queue depth and age,
uncertain operation counts, and recent metric samples.

**Rationale:** Operators need live dependency health without a separate
monitoring stack. Reads are audited; no mutating operational actions are added
in this phase beyond existing RBAC.

## Out of scope for this phase

- Client-side (browser) fetch timeouts and retry UI.
- Multi-node distributed coordination of circuit breakers / rate limits
  (process-local by design).
- A separate Prometheus metrics endpoint (Nexus Control exposes the same
  samples).
- Migrations beyond the `idempotency_keys` table (deployment applies
  `packages/database/prisma/migrations`).
