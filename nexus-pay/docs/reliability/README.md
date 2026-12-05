# Reliability engineering — Nexus Pay

This directory documents the reliability-hardening phase for Nexus Pay: failure
boundaries, timeouts, idempotency, backpressure, retries, circuit breakers,
webhooks, background jobs, observability, and recovery.

## Scope

This is a reliability-engineering phase, not a product release. It preserves the
existing architecture and focuses exclusively on eliminating reliability
weaknesses in the current implementation:

- slow dependencies, network failures, database outages and queue backlogs
- duplicate requests, worker crashes and webhook retries
- partial failures that could corrupt financial state or duplicate payments

## Navigation

| Document | Contents |
| --- | --- |
| [HLD.md](./HLD.md) | Failure domains, dependency boundaries, critical paths, isolation, backpressure and recovery architecture |
| [LLD.md](./LLD.md) | Timeout configuration, idempotency contracts, retry policies, circuit breakers, queue handling, webhook processing, database safeguards |
| [FAILURE-MATRIX.md](./FAILURE-MATRIX.md) | Failure scenarios, expected behaviour and recovery actions (the test matrix is derived from this) |
| [SLO-SLI.md](./SLO-SLI.md) | Proposed service-level indicators and objectives; targets vs measured telemetry |
| [RUNBOOKS.md](./RUNBOOKS.md) | Operational steps for database outages, Raftline failures, queue backlogs, provider outages, worker crashes and reconciliation incidents |
| [TEST-STRATEGY.md](./TEST-STRATEGY.md) | Fault injection, concurrency, idempotency, timeout and recovery test approach |
| [DECISIONS.md](./DECISIONS.md) | Architecture decisions and their rationale |

## Where the controls live

- `apps/web/lib/resilience/` — centralized resilience configuration, circuit
  breaker, retry policy, deadline helpers, resilient HTTP client, idempotency
  enforcement, metrics registry, structured logger, graceful shutdown
- `apps/web/lib/payments/ledger-lock.ts` — advisory ledger locks; DB transactions
  are never held open during Raftline calls
- `packages/api-client/` — Raftline client: per-call timeouts, overall deadline
  across leader retries, backoff between leader attempts, ambiguous outcome
  codes (timeout is not treated as failure)
- `packages/database/prisma/schema.prisma` + `packages/database/src/index.ts` —
  `idempotency_keys` table, bounded financial transactions
- `apps/web/app/api/payments/send/route.ts` — `Idempotency-Key` header enforced
  via `withIdempotency`
- `apps/web/app/control/reliability/route.ts` — Nexus Control reliability view
  (circuit breakers, idempotency, queue depth, uncertain financial operations)
- `tests/unit/resilience/` — fault injection, concurrency, idempotency and
  deadline unit tests

## Core financial rules (existing, preserved)

1. Raftline is the only ledger. PostgreSQL stores metadata, never authoritative
   balances.
2. Success requires a verified committed receipt — HTTP acceptance is not
   success.
3. Ambiguous outcomes stay `UNKNOWN` / `RECONCILIATION_REQUIRED`.
4. No new idempotency key after a timeout; repeated submissions reuse the
   original intent.
5. Raftline has no reversal operation — refunds are request + audited review
   only, never a simulated payout.
6. Webhook delivery is asynchronous via a durable outbox; it never runs inside a
   settlement transaction.
7. A timeout is not a failed payment: uncertain outcomes are reconciled using
   the original operation identity and idempotency key.
