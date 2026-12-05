# Architecture decisions — data integrity

## D-01: Runtime validation module instead of ad-hoc route validation

**Decision:** Create `apps/web/lib/contract/validation.ts` with `validatePayload`/`safeValidatePayload`,
money/timestamp validation, null/empty distinction, and versioned event validation.

**Rationale:** Most routes validate request bodies, but webhook receivers and job payloads were validated
inside service functions, allowing malformed input to reach service logic. A single module enforces
validation consistently at every untrusted boundary.

**Trade-off:** One extra validation layer; routes that already validate are unchanged (they continue to
use `@nexus/validation` schemas directly).

## D-02: Check constraints in raw SQL migrations, not Prisma `@@check`

**Decision:** Add CHECK constraints via raw SQL migration
`20261205000000_data_integrity_constraints` rather than `@@check` in schema.prisma.

**Rationale:** The Prisma `@@check` field-reference syntax was not accepted by the installed Prisma
version's schema parser. Raw SQL is explicit, version-safe, and under our control.

**Trade-off:** Constraints live outside schema.prisma; schema drift must be reviewed manually. The
schema.prisma remains the source of truth for structure; migrations own the constraints.

## D-03: Only add missing constraints (avoid duplication)

**Decision:** The migration adds only constraints not already covered by `release2_invariants`
(`wallets` provisioningAttempts, `transaction_records` balanceAfterMinor, attempt counts, bill payment
amounts, idempotency key shape/TTL).

**Rationale:** `release2_invariants` already enforces `amountMinor > 0`, currency format, attempts >= 0,
and settlement verification on `payment_intents`, `funding_operations`, `transaction_records`.
Duplicating them would cause migration conflicts.

## D-04: Event schemaVersion carried in payload JSON, not a new column

**Decision:** `schemaVersion` is part of the event `payload` JSON and validated by
`validateVersionedEvent`; no new database column was added.

**Rationale:** Adding a column requires a migration and risks downtime. Storing version in the payload
JSON is additive and backward-compatible with existing event rows.

## D-05: No new indexes added

**Decision:** The query/index review confirmed existing composite indexes (`status, nextAttemptAt` for
workers, `status, expiresAt` for idempotency cleanup, etc.) already cover the measured access patterns.

**Rationale:** Additional indexes increase write cost and storage; not every column should be indexed.

## D-06: Raftline remains authoritative; PostgreSQL never an independent balance

**Decision:** Reaffirmed from the reliability phase. No schema change gives PostgreSQL an independent
wallet balance; financial mutations commit local state first, call Raftline outside the transaction, then
record the verified outcome.

**Rationale:** Prevents PostgreSQL from becoming a second source of truth for wallet balances.
