# Nexus Pay reliability runbooks

Operational procedures for the reliability controls. All Nexus Control actions
require an authenticated administrator (`SUPER_ADMIN`/`OPERATOR` as appropriate)
and are recorded in the append-only admin audit log.

## 1. PostgreSQL outage

**Symptoms:** payment and wallet requests fail within deadlines; no unbounded
connection waiting (pool ceiling 12, 5s acquisition).

1. Confirm database connectivity from the application host.
2. Fail over to the standby replica per infrastructure procedure.
3. Verify no in-flight transactions were left open: application transactions are
   bounded at 10s and never hold Raftline calls, so partial transactions are
   rolled back by PostgreSQL on disconnect.
4. After recovery, check the reconciliation backlog:
   - `SELECT count(*) FROM payment_intents WHERE status IN ('UNKNOWN','RECONCILIATION_REQUIRED');`
   - `SELECT count(*) FROM funding_operations WHERE status IN ('UNKNOWN','RECONCILIATION_REQUIRED');`
5. Reconcile each uncertain operation against Raftline using the original
   idempotency key (Nexus Control → Payments → Reconciliation).

## 2. Raftline failure or leader change

**Symptoms:** payment calls time out; intents move to `UNKNOWN`; no duplicate
settlement is created.

1. Open Nexus Control → Cluster → Nodes; confirm which nodes are reachable and
   which is leader.
2. If no leader is elected, follow Raftline cluster recovery (Raftline
   repository runbook).
3. For each `UNKNOWN`/`RECONCILIATION_REQUIRED` payment intent, reconcile using
   the original idempotency key against `/v1/payments/transactions?ref=<key>`.
4. Never create a new settlement with a new key. A timeout is not a failed
   payment.
5. Once reachable, the leader cache (5s TTL) re-resolves automatically.

## 3. Queue backlog (scheduled payments / webhooks / bill sync)

**Symptoms:** oldest job age above 15 minutes; queue depth rising.

1. Nexus Control → `/control/reliability`: queue depth, oldest job age, worker
   health.
2. Check for a rejected overlap (503 on run routes): only one scheduler run and
   one webhook run execute at a time.
3. For webhooks: confirm delivery endpoints are reachable; dead-lettered
   deliveries can be manually retried (Nexus Control → Merchant → Webhooks →
   Deliveries → Retry).
4. For scheduled payments: executions stay `PENDING`/`RETRY_PENDING`; they are
   reclaimed on the next scheduler run once capacity returns.
5. Never clear the queue by deleting durable financial rows; pending financial
   work must remain visible.

## 4. External provider outage (biller, FX, travel, insurance)

**Symptoms:** provider calls hit the 20s overall deadline; payments/bills move
to `UNKNOWN`.

1. Identify the provider from the failed call context (per-provider circuit
   breakers in `/control/reliability`).
2. Circuit breaker opens after 5 failures in 60s; calls fail fast while open.
3. After the 30s recovery window, one half-open probe verifies recovery.
4. For wallet-settled bills where the provider outcome is unknown: leave the
   bill `UNKNOWN`, open a reconciliation case, never mark the bill paid
   without provider confirmation.
5. AI/model endpoint failure does not affect payments; verify wallet balance
   retrieval still works (balance source reports `RAFTLINE_UNAVAILABLE`).

## 5. Worker crash

**Symptoms:** a scheduled payment or webhook delivery stops progressing.

1. Jobs are PostgreSQL rows with leases (5 minutes). A crashed worker's lease
   expires; the next run reclaims the job.
2. Financial effect is protected by the idempotency key: a settlement already
   submitted to Raftline is reconciled under the original key, never re-sent.
3. Verify no `UNKNOWN` payments aged beyond the reconciliation window.

## 6. Reconciliation incident

**Symptoms:** payments stuck in `UNKNOWN`/`RECONCILIATION_REQUIRED`.

1. List uncertain operations (Nexus Control → Payments → Reconciliation, or the
   `/control/reliability` count).
2. For each: re-read Raftline with the original idempotency key.
   - Receipt found and matches → mark `SETTLED`/`REJECTED` (receipt replay is
     idempotent; `isIdempotentReplay` recorded).
   - No receipt → leave `RECONCILIATION_REQUIRED`; re-check later.
   - Conflict with earlier local rejection → escalate to manual review; never
     overwrite either side.
3. Reconciliation uses verified existing interfaces only (`getTransaction` by
   idempotency key); it never creates a new financial operation.
4. Record every resolution in the admin audit log.

## 7. Circuit breaker open

1. `/control/reliability` shows breaker state per dependency.
2. While open, fail-fast responses go to clients (503-equivalent controlled
   response); unrelated services keep working.
3. Wait for the recovery window (30s) or trigger a controlled probe; confirm
   dependency health before allowing full traffic.

## 8. Idempotency conflict

**Symptoms:** client receives 409 `IDEMPOTENCY_KEY_PAYLOAD_CONFLICT`.

1. The client reused a key with a different payload. Do not rotate the key and
   retry blindly.
2. Have the client correct the payload, or issue a new operation with a new
   key.
3. Audit the conflict (counter `nexus_pay_idempotency_conflict_total`).

## 9. Graceful shutdown

SIGTERM/SIGINT trigger bounded shutdown hooks (15s per hook), then the
PostgreSQL pool disconnects. In-flight financial work completes under its
deadlines; uncertain outcomes remain `UNKNOWN` for reconciliation after
restart.
