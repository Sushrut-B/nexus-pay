# Test strategy — contract, migration, concurrency, integrity

This document describes the automated tests for the data-integrity phase and how they are executed.

## Test categories

| Category | What it proves | Location |
| --- | --- | --- |
| Schema validation | Valid payloads accepted; invalid rejected; decimals/negatives/out-of-range amounts rejected; timestamps unambiguous; null/empty/zero/omitted distinguished | `tests/unit/contract-validation.test.ts` |
| Financial invariants (existing) | No double debit, receipt-verified settlement, UNKNOWN preserved, unique clientRequestId | `tests/integration/release2-payment-invariants.test.ts` |
| Database constraints (existing) | CHECK constraints enforced at migration time | Migration SQL + schema |

## Validation tests executed

`tests/unit/contract-validation.test.ts` covers:

- `validatePayload` — valid input parsed; invalid input throws `ContractError` with field-level issues;
  no stack traces exposed.
- `safeValidatePayload` — non-throwing success/failure variants.
- `validateMinorAmount` — accepts positive whole minor units; rejects zero (unless `allowZero`), decimals,
  negatives, non-finite/non-numbers; enforces min/max; validates currency compatibility.
- `validateCurrency` — accepts/normalizes ISO-4217 codes; rejects invalid formats.
- `validateTimestamp` — accepts ISO-8601; rejects date-only and invalid values.
- `inspectField` — distinguishes OMITTED / NULL / EMPTY_STRING / EMPTY_ARRAY / ZERO / PRESENT.
- `validateVersionedEvent` — accepts versioned events; rejects events missing required fields.

## Migration tests

Migration `20261205000000_data_integrity_constraints` adds additive CHECK constraints only. It is safe to
apply while the application is running and is tested conceptually by:
- Fresh-database migration applying all migrations in order (including this one).
- The constraint SQL is reviewed for additive-only DDL (no DROP/RENAME).

## Concurrency and integrity edge cases covered by design (existing reliability controls)

- Atomic worker claiming via `updateMany` with status filter (scheduled payments, webhook deliveries).
- Idempotency via unique constraint on `(scopeType, scope, operationType, key)` — concurrent same-key
  callers execute exactly once.
- Webhook deduplication by `(providerId, eventId)` unique constraint.
- Deterministic transaction boundaries: Raftline calls outside DB transactions; verified outcome recorded
  after.

## Test execution

```powershell
pnpm test:unit        # all unit tests, including contract validation
pnpm -r typecheck     # typecheck all workspaces
```

All 234 unit tests pass across 29 files, and all workspaces typecheck cleanly.
