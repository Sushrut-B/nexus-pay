# Reliability test strategy

## Approach

Tests use fault injection, controlled dependency failures and concurrency — not
only mocked happy-path responses. The suite runs without live infrastructure
(`pnpm test:unit`); integration tests require PostgreSQL and the five-node
Raftline cluster (`pnpm test:integration`) and E2E tests use Playwright
(`pnpm test:e2e`).

## Test categories

| Category | What it proves | Location |
| --- | --- | --- |
| Circuit breaker transitions | Closed → open → half-open; fail fast; per-dependency isolation; probe limits; recovery | `tests/unit/resilience/circuit-breaker.test.ts` |
| Retry policy | Backoff with jitter; max attempts; overall deadline; non-retryable errors fail immediately; `defaultIsRetryable` classifications | `tests/unit/resilience/retry.test.ts` |
| Deadlines | Slow tasks rejected within the deadline; `onAbort` fires; sleep abort | `tests/unit/resilience/time.test.ts` |
| Resilient HTTP | Error classification (DNS/TLS/connect/timeout/HTTP), ambiguity of 5xx/429, circuit breaker fail fast | `tests/unit/resilience/http-client.test.ts` |
| Idempotency | First execution persists result; same key + same payload replays; same key + different payload → 409; failures replayed; concurrent same-key callers execute exactly once | `tests/unit/resilience/idempotency.test.ts` |
| Financial invariants (existing) | No double debit, receipt-verified settlement, UNKNOWN preserved, unique clientRequestId | `tests/integration/release2-payment-invariants.test.ts` |
| Ledger lock (existing/adjusted) | Lock acquisition bounded; operation runs outside the DB transaction | Verified by code review + unit-level coverage of `ledger-lock.ts` |

## Concurrency and fault injection patterns used

- **Concurrent same-key execution:** two `withIdempotency` calls race; the mock
  Prisma unique constraint lets exactly one reserve the key; the other polls
  and replays. Asserts `execute` runs once and both results are identical.
- **Slow dependency:** a fetch promise that never resolves; the read deadline
  aborts it and classifies the error as ambiguous (`READ_TIMEOUT`).
- **Dependency failure:** fetch rejects with `ECONNREFUSED`; classified
  `CONNECT_ERROR`, non-ambiguous; circuit breaker trips and fails fast.
- **Overall deadline:** retry task that always fails; deadline (100ms) bounds
  total time regardless of `maxAttempts`.
- **Worker overlap:** route-level guard rejects a second concurrent run with
  503.

## What is NOT tested here (requires live infrastructure)

- Live Raftline failover: leader death, new term, heal, settlement, audit
  (existing live failover drill, documented in README Verification).
- Database failover and pool exhaustion under concurrent load.
- End-to-end payment journeys under chaos (Playwright suite against production
  mode).

These are exercised by `pnpm test:integration` (live PostgreSQL + Raftline) and
`pnpm exec playwright test --config playwright.prod.config.ts` when the
infrastructure is available.

## Test execution

```powershell
pnpm test:unit          # all unit tests, including resilience suite
pnpm test:integration   # requires RUN_INTEGRATION=1 and live infra
```

All 208 unit tests pass on the current baseline (173 pre-existing + 35 added
for resilience controls).
