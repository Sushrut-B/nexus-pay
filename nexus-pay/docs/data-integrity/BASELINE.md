# Data Integrity Baseline Assessment

## Scope

This baseline was produced by inspecting the Nexus Pay repository (apps/web,
packages/api-client, packages/database, packages/validation, packages/shared-types)
and the Raftline repository (C:\Sushrut\projects\Raftline). It reflects the
state AFTER the reliability-hardening phase (timeouts, idempotency, backpressure,
retries, failure recovery) was committed locally as commits 43043e0..df71264.

## Existing strengths (reliability phase, already implemented)

- `packages/database/prisma/schema.prisma`: `IdempotencyKey` model with unique
  key, composite unique on (scopeType, scope, operationType, key), status enum,
  TTL via expiresAt.
- `packages/database/src/index.ts`: `withFinancialTransaction(fn, {maxWaitMs,
  timeoutMs})` with bounded transaction timeouts (default 5s wait, 10s timeout);
  `disconnectDatabase()` for graceful shutdown.
- `apps/web/lib/payments/ledger-lock.ts`: advisory ledger locks acquired in a
  short local transaction; Raftline calls run OUTSIDE any DB transaction.
- `apps/web/lib/resilience/idempotency.ts`: `withIdempotency()` atomic reserve
  via unique constraint, replay/complete/fail, fingerprint-based conflict
  rejection, in-flight dedup.
- `apps/web/lib/resilience/circuit-breaker.ts`: per-dependency closed/open/
  half-open breakers.
- `apps/web/lib/resilience/retry.ts`: exponential backoff + jitter, overall
  deadline, caller-controlled retryability.
- `apps/web/lib/resilience/http-client.ts`: connect/read deadlines, AbortSignal,
  error classification, per-dependency breaker.
- `apps/web/app/api/payments/send/route.ts`: `Idempotency-Key` header enforced
  via `withIdempotency`.
- `packages/api-client/`: SDK-level Raftline timeouts, overall deadline across
  leader retries, dynamic leader resolution, ambiguous outcomes.

## Schema risks

| # | Component | Finding | Severity |
|---|-----------|---------|----------|
| S-01 | `Wallet` | `amountMinor`-equivalent is not stored on Wallet; balance is authoritative only in Raftline. Wallet has no balance column. No check constraint on `provisioningAttempts` (could grow unbounded on repeated failures). | Medium |
| S-02 | `PaymentIntent` / `FundingOperation` | No check constraint ensuring `amountMinor > 0`. No check constraint linking `currency` to a supported ISO-4217 code. | Medium |
| S-03 | `TransactionRecord` | `balanceAfterMinor` is nullable with no check constraint. `amountMinor` has no `> 0` check. `paymentRef` unique but sparse nulls allowed (multiple nulls). | Medium |
| S-04 | `IdempotencyKey` | `expiresAt` has no default; relies on application to set. No partial index on unexpired records for fast cleanup. | Low |
| S-05 | `ScheduledPaymentExecution` | `executionKey` unique but no check on format. `nextAttemptAt` nullable with no constraint linking to attempt count. | Low |
| S-06 | `MerchantWebhookDelivery` / `MerchantWebhookEvent` | No check constraint on `attempt >= 0`. No index on `nextAttemptAt` for worker claiming (query filters on status + nextAttemptAt). | Medium |
| S-07 | `BillPaymentIntent` | `providerRequestRef` not unique; no check on `amountMinor > 0`. | Medium |
| S-08 | Foreign keys | Most relations use `onDelete: Cascade`/`SetNull`. Need to verify no orphan risk where cascade is inappropriate (e.g., financial records should arguably be restricted, not cascaded). | Medium |

## API contract inconsistencies

| # | Component | Finding | Severity |
|---|-----------|---------|----------|
| C-01 | Route handlers | Most routes validate request bodies with zod `.parse()`, but webhook receivers and job payloads are validated inside service functions, not at the route boundary. A malformed webhook body can reach service logic before rejection. | Medium |
| C-02 | Error responses | `handleRouteError` maps ZodError to 400 VALIDATION_ERROR with field-level errors. Consistent. Prisma P2002 mapped to 409 but message is generic ("That value is already in use.") — does not identify which constraint/field. | Low |
| C-03 | Null vs omitted | Patch-style update schemas use `.optional()` + `.refine("Nothing to update")`. Omitted vs null vs empty string is not consistently distinguished (e.g., `groupUpdateSchema` treats `description: null` as intentional clear). | Medium |
| C-04 | Financial amounts | Validation schemas use `.int()` and min/max bounds. Good. But service-layer amount handling (e.g., `schedule-engine.ts` line 89: `Number(schedule.amountMinor)`) converts BigInt to Number without overflow check. | Medium |

## Missing runtime validation

| # | Component | Finding | Severity |
|---|-----------|---------|----------|
| V-01 | Webhook receivers | `billWebhookSchema`, `insuranceWebhookSchema`, `creditWebhookSchema`, `travelWebhookSchema` validate structure but not the `payload` contents (`z.record(z.unknown())`). Malformed provider payloads pass route validation. | Medium |
| V-02 | Background jobs | Job payloads (scheduled payment executions, webhook deliveries, bill sync jobs) are not validated against a schema before processing. | Medium |
| V-03 | External provider responses | Responses from Raftline and external adapters are parsed but not validated against a response schema before domain use. | Medium |
| V-04 | AI-generated outputs | Finance Assistant outputs are not validated before domain use (read-only risk gateway, but outputs still flow into UI). | Low |

## Unsafe database migrations

| # | Component | Finding | Severity |
|---|-----------|---------|----------|
| M-01 | Migration framework | Prisma Migrate. All migrations are in `packages/database/prisma/migrations/`. No migration safety helper, no expand-and-contract tooling, no pre/postcondition documentation in migration SQL. | Medium |
| M-02 | Destructive changes | No explicit distinction between reversible and irreversible migrations. No backup requirement documented. | Medium |
| M-03 | Large-table changes | No bounded-batch backfill helper. No concurrent/low-lock index creation guidance. | Medium |

## Missing constraints

| # | Component | Finding | Severity |
|---|-----------|---------|----------|
| X-01 | `Wallet` | No check on `provisioningAttempts >= 0`. No check on `currency` format. | Low |
| X-02 | `PaymentIntent` / `FundingOperation` | No check `amountMinor > 0`. No check `currency` ISO-4217 format. | Medium |
| X-03 | `TransactionRecord` | No check `amountMinor > 0`. No check `balanceAfterMinor >= 0` when present. | Medium |
| X-04 | `ScheduledPaymentExecution` | No check `attemptCount >= 0`. | Low |
| X-05 | `MerchantWebhookDelivery` | No check `attempt >= 0`. | Low |
| X-06 | `BillPaymentIntent` | No check `amountMinor > 0`. | Medium |

## Transaction-boundary weaknesses

| # | Component | Finding | Severity |
|---|-----------|---------|----------|
| T-01 | `schedule-engine.ts` | `getOrCreatePaymentIntent` + `executePaymentIntent` are called OUTSIDE a transaction (Raftline call must be outside, correct). But the subsequent `prisma.$transaction` only wraps the execution record update + schedule update + notifications. The payment intent creation is separate. Acceptable given Raftline boundary, but the payment intent could be created while schedule execution record update fails → inconsistent state. | Medium |
| T-02 | `merchant/payment-service.ts` | `processMerchantPayment` calls `getOrCreatePaymentIntent` + `executePaymentIntent` outside transaction (correct), then creates `merchantPayment` + updates order/link + notifications in ONE `$transaction`. Good. | Low |
| T-03 | Webhook processing | `processBillWebhook` updates `billProviderTransaction` + `billPaymentIntent` in separate calls, not one transaction. Could leave inconsistent state if one fails. | Medium |

## Indexing problems

| # | Component | Finding | Severity |
|---|-----------|---------|----------|
| I-01 | `merchantWebhookDelivery` | Queries filter `status IN (...) AND nextAttemptAt <= now`. No composite index on (status, nextAttemptAt). | Medium |
| I-02 | `scheduledPaymentExecution` | Queries filter `status IN (...) AND nextAttemptAt <= now`. Has `@@index([status, nextAttemptAt])`. Good. | Low |
| I-03 | `IdempotencyKey` | Has `@@index([status, expiresAt])` for cleanup. Good. | Low |
| I-04 | `TransactionRecord` | Has `@@index([userId, occurredAt])`, `@@index([userId, direction, status])`. Good for history queries. | Low |
| I-05 | `PaymentIntent` | Has `@@index([status, lastAttemptAt])` for reconciliation polling. Good. | Low |

## Backward-compatibility risks

| # | Component | Finding | Severity |
|---|-----------|---------|----------|
| B-01 | Event payloads | No `schemaVersion` field on internal events (`merchantWebhookEvent`, `providerCallbackEvent`, etc.). Older consumers cannot distinguish new payload shapes. | Medium |
| B-02 | Enum evolution | Enums (e.g., `PaymentIntentStatus`, `TransactionStatus`) are open strings in Prisma. Adding a new value is additive, but removing/changing meaning is breaking. No deprecation policy. | Medium |
| B-03 | API responses | No versioned response envelopes. Adding fields is additive-safe; removing fields breaks older clients. | Medium |

## Data-integrity risks

| # | Component | Finding | Severity |
|---|-----------|---------|----------|
| D-01 | Double execution | `withIdempotency` prevents duplicate execution for API-triggered payments. Background scheduled payments use `executionKey` + atomic claim. Good coverage. | Low |
| D-02 | Webhook dedup | `billProviderWebhook` has unique on (providerId, eventId). `merchantWebhookEvent` dedups by idempotency. Good. | Low |
| D-03 | Raftline boundary | `ledger-lock.ts` correctly keeps Raftline calls outside DB transactions. `withFinancialTransaction` enforces bounded timeouts. Good. | Low |
| D-04 | Numeric overflow | Amounts stored as BigInt. Validation uses `.int()`. Service-layer `Number(schedule.amountMinor)` conversion lacks overflow check. | Medium |

## Test coverage gaps

| # | Area | Finding | Severity |
|---|------|---------|----------|
| T-01 | Contract tests | No automated contract tests validating request/response schemas or error structures. | Medium |
| T-02 | Migration tests | No migration tests (fresh DB, upgrade from legacy, backfill, restart). | Medium |
| T-03 | Concurrency tests | No concurrent duplicate-payment or worker-claim tests beyond existing unit tests. | Medium |
| T-04 | Validation tests | Existing `tests/unit/validation.test.ts` covers shared-types money, not the zod schemas. | Low |

## Prioritized recommended fixes

1. **Create runtime validation module** (`apps/web/lib/contract/validation.ts`): consistent `validatePayload` helper, money amount validation, schema versioning for events, null/empty distinction.
2. **Add schemaVersion to event payloads** and document event contract.
3. **Add check constraints** to schema: `amountMinor > 0`, currency format, attempt counts >= 0, balance >= 0.
4. **Add composite indexes** on `merchantWebhookDelivery(status, nextAttemptAt)`.
5. **Document migration strategy** (expand-and-contract) and add migration safety guidance.
6. **Add contract, migration, concurrency tests.**
7. **Document API contracts** (API-CONTRACTS.md).
