# Low-level design — runtime validation, transactions, constraints, migrations

This document describes the implemented data-integrity controls. Everything here exists in source code;
nothing is described as implemented that is only proposed.

## Runtime schema validation

`apps/web/lib/contract/validation.ts` provides a single, consistent validation layer at every untrusted
boundary. It wraps the existing zod schemas in `@nexus/validation`.

### `validatePayload(schema, input, context)`

Parses and sanitizes input against a zod schema. Throws `ContractError` on failure. Route error handlers
(`handleRouteError` in `apps/web/lib/api/response.ts`) map `ContractError` and `ZodError` to 400
`VALIDATION_ERROR` with field-level details. Stack traces and internal details are never exposed.

Used for: API request bodies, query parameters, headers used for business decisions, webhook payloads,
background-job payloads, external provider responses.

### `safeValidatePayload(schema, input)`

Non-throwing variant returning `{ success, value }` or `{ success, error: ContractError }`. Used by
middleware that short-circuits on invalid input.

### Financial amount validation

`validateMinorAmount(value, options)` enforces:
- Integer minor units (paise for INR); floating-point amounts are rejected (never authoritative money).
- `min` / `max` bounds; `allowZero` to distinguish zero from omitted/null.
- Currency compatibility via `isValidCurrencyCode` / `currencyExponent` from `@nexus/shared-types`.
- Safe-integer range; rejects `NaN`, `Infinity`, non-numbers.

`validateCurrency(value)` validates and normalizes an ISO-4217 code (3 uppercase letters).

### Timestamps

`validateTimestamp(value)` requires an unambiguous ISO-8601 timestamp with date and time; returns a
normalized UTC ISO string. Rejects date-only and invalid values.

### Null / empty distinction

`inspectField(record, key)` distinguishes `OMITTED`, `NULL`, `EMPTY_STRING`, `EMPTY_ARRAY`, `ZERO`, and
`PRESENT`. Callers never silently convert a meaningful zero into null or vice versa.

### Schema versioning for events

`VersionedEventSchema` and `validateVersionedEvent(input, context)` enforce that durable events carry
`schemaVersion`, `eventId`, `eventType`, `occurredAt` (plus optional `aggregateId`, `correlationId`, and
`payload`). Unknown event versions are not rejected here; the consumer decides. Old payloads are never
silently reinterpreted with new semantics.

## Database constraints

Additive CHECK constraints (raw SQL migration
`20261205000000_data_integrity_constraints`) complement the invariants already enforced by
`release2_invariants`:

| Table | Constraint | Purpose |
| --- | --- | --- |
| `wallets` | `provisioningAttempts >= 0` | Attempts never negative |
| `transaction_records` | `balanceAfterMinor IS NULL OR balanceAfterMinor >= 0` | Balance never negative |
| `scheduled_payment_executions` | `attemptCount >= 0` | Attempts never negative |
| `merchant_webhook_deliveries` | `attempt >= 0` | Attempts never negative |
| `bill_payment_intents` | `amountMinor > 0`, `feeMinor >= 0`, `totalMinor > 0` | Amounts valid |
| `idempotency_keys` | key shape regex; `expiresAt > now()` | Valid keys, future TTL |

Existing `release2_invariants` already enforces on `payment_intents`, `funding_operations`, and
`transaction_records`: `amountMinor > 0`, currency format `^[A-Z]{3}$`, idempotency-key shape,
attempts >= 0, settled/rejected/completed verification, no self-payment.

## Indexes

Composite indexes supporting atomic worker-claiming and deduplication lookups already exist:

- `scheduled_payment_executions(status, nextAttemptAt)` — claim due executions
- `merchant_webhook_deliveries(status, nextAttemptAt)` — claim due deliveries
- `idempotency_keys(status, expiresAt)` — expired-key cleanup
- `payment_intents(status, lastAttemptAt)` — reconciliation polling
- `transaction_records(userId, occurredAt)` — history queries

No new indexes were added beyond those already present; the baseline review confirmed they match the
measured access patterns.

## Transactions

`withFinancialTransaction(fn, { maxWaitMs, timeoutMs })` in `packages/database/src/index.ts` wraps
financial mutations with explicit bounds (default 5s wait, 10s timeout). Related local state changes use
a single transaction:

- `schedule-engine.ts`: execution record update + schedule update + notifications (after Raftline call).
- `merchant/payment-service.ts`: `merchantPayment` creation + order/link updates + notifications.

Ledger locks (`ledger-lock.ts`) are acquired in a short local transaction; the Raftline call runs
**outside** any DB transaction, then the verified outcome is recorded.

## Safe migrations

Migration `20261205000000_data_integrity_constraints` adds only additive CHECK constraints. No columns
are dropped or renamed. Existing data is assumed to satisfy the invariants (verified by baseline). Each
migration is versioned, tracked, reproducible, and has documented preconditions/postconditions.
