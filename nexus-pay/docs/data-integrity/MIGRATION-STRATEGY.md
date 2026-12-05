# Migration strategy — expand and contract

Database changes follow a zero-downtime expand-and-contract strategy so old and new application versions
can coexist during deployment. This is implemented with Prisma Migrate plus explicit SQL migrations.

## Stage A — Expand

Introduce backward-compatible changes only:
- Add new nullable columns.
- Add new tables.
- Add indexes using nonblocking techniques supported by the database.
- Add new fields without removing old fields.
- Introduce compatibility views or mappings where appropriate.

The old application version must continue functioning after stage A.

## Stage B — Migrate data

If existing records need transformation:
- Use resumable, bounded batch processing (not full-table loads).
- Avoid long-running transactions.
- Track migration progress in a durable table.
- Make the backfill idempotent (re-running is safe).
- Handle partially migrated records.
- Verify transformed values against constraints.
- Monitor database load during the backfill.
- Allow safe restart after interruption.

A migration is not considered complete merely because a job started.

## Stage C — Transition application reads and writes

Deploy application code that works with both old and new schema representations:
- Temporarily dual-read or dual-write where required.
- Define one authoritative representation.
- Prevent conflicting concurrent writes.
- Monitor discrepancies between old and new representations.

Dual-write must not create two independent sources of truth. For financial records, Raftline remains the
single authoritative source; PostgreSQL never independently mutates wallet balances.

## Stage D — Contract

Only after confirming old application versions no longer depend on the legacy schema:
- Remove obsolete columns or tables.
- Remove deprecated API fields.
- Remove compatibility logic.
- Apply constraints that were deferred during expansion.

Destructive contract migrations are **not** executed automatically during the initial deployment.

## Migration safeguards

Every migration:
- Has a clear purpose and is versioned and tracked in `packages/database/prisma/migrations/`.
- Is reproducible in supported environments.
- Has documented preconditions and postconditions.
- Avoids unnecessary table locks and unbounded data transformations.
- Is safe to resume where possible.
- Is tested against representative existing data.

For large tables: bounded batches, indexed pagination/cursor, no full-table memory loads, monitored
transaction duration, verified row counts and data integrity.

## Migration rollback

Rollback behavior is defined for every migration:

| Type | Rollback behavior |
| --- | --- |
| Safe application rollback | Re-deploy previous app version; schema remains compatible (stage A additive changes) |
| Reversible schema changes | Reverse the DDL (drop added column/index/table) |
| Irreversible data transformations | Not reversible; forward-fix only |
| Forward-fix-only changes | Require verified backup, data validation report, documented forward-recovery, explicit operator awareness |

Irreversible migrations (e.g. data transformations that destroy information) require:
- A verified backup or recovery strategy.
- A data validation report.
- A documented forward-recovery procedure.
- Explicit operator awareness before execution.

## Current migration

`20261205000000_data_integrity_constraints` adds only additive CHECK constraints to:
`wallets`, `transaction_records`, `scheduled_payment_executions`,
`merchant_webhook_deliveries`, `bill_payment_intents`, `idempotency_keys`.

No columns are dropped or renamed. It is safe to apply while the application is running. It complements
the existing `release2_invariants` migration (check constraints on `payment_intents`,
`funding_operations`, `transaction_records`).
